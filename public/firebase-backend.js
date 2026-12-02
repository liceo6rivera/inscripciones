import {initializeApp} from 'firebase/app';
import {getAuth,GoogleAuthProvider,signInWithPopup,signOut,setPersistence,browserSessionPersistence,onAuthStateChanged,connectAuthEmulator,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,updateProfile,reload} from 'firebase/auth';
import {initializeFirestore,memoryLocalCache,collection,doc,getDoc,getDocs,onSnapshot,runTransaction,serverTimestamp,connectFirestoreEmulator} from 'firebase/firestore';
import {firebaseConfig} from './firebase-config.js';
import {documentKey,splitStudent,validate,HEALTH_KEYS} from './data-policy.js';

const local=import.meta.env.VITE_USE_EMULATORS==='true';
const app=initializeApp(local?{...firebaseConfig,projectId:'demo-inscripciones'}:firebaseConfig),auth=getAuth(app);
const db=initializeFirestore(app,{localCache:memoryLocalCache()});
if(local){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080);}
await setPersistence(auth,browserSessionPersistence);
const ready=new Promise(resolve=>{const stop=onAuthStateChanged(auth,()=>{stop();resolve();});});
let current=null,cache=[],health=new Map(),unsub=[],generation=0,dataCallback=()=>{},errorCallback=()=>{};
let requestsCallback=()=>{},accessCallback=()=>{},requestCache=[],accessStop=null,accessUid=null;
const staffRef=email=>doc(db,'staff',email.toLowerCase());
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const view=s=>({...s,...(current?.role==='admin'?health.get(s.id)||{}:{})});
const publish=()=>dataCallback(cache.map(view));
export function listen(data,error){dataCallback=data;errorCallback=error;}
export function stop(){generation++;unsub.forEach(fn=>fn());unsub=[];current=null;cache=[];health.clear();requestCache=[];if(accessStop)accessStop();accessStop=null;accessUid=null;}
export async function login(){await signInWithPopup(auth,new GoogleAuthProvider());}
export async function loginWithPassword(email,password){await signInWithEmailAndPassword(auth,email.trim(),password);}
export async function register(email,password,displayName){
  if(password.length<12)throw fail('Utiliza una contraseña de al menos 12 caracteres.');
  const {user}=await createUserWithEmailAndPassword(auth,email.trim(),password);
  await updateProfile(user,{displayName:displayName.trim().slice(0,100)});
  try{await sendEmailVerification(user);}catch{throw fail('La cuenta se creó, pero no pudimos enviar la verificación. Usa «Reenviar verificación».');}
}
export async function verifyEmail(){await ready;if(!auth.currentUser)throw fail('Primero inicia sesión.',401);await sendEmailVerification(auth.currentUser);}
export async function resetPassword(email){try{await sendPasswordResetEmail(auth,email.trim());}catch(error){if(error.code!=='auth/user-not-found')throw error;}}
export function observeAccess(callback){accessCallback=callback;}
export function observeRequests(callback){requestsCallback=callback;}
function observeOwnRequest(identity){
  if(accessUid===identity.uid)return;
  if(accessStop)accessStop();accessUid=identity.uid;let previous;
  accessStop=onSnapshot(doc(db,'accessRequests',identity.uid),snapshot=>{
    const next=JSON.stringify(snapshot.exists()?snapshot.data():null);
    if(previous!==undefined&&previous!==next)accessCallback();previous=next;
  },()=>{});
}
export async function logout(){stop();await signOut(auth);}
export async function requestEditingAccess(){
  await ready;const identity=auth.currentUser;
  if(!identity)throw fail('Primero ingresa con Google o crea una cuenta.',401);
  await reload(identity);await identity.getIdToken(true);
  if(!identity.emailVerified)throw fail('Verifica tu correo antes de solicitar acceso.');
  const ref=doc(db,'accessRequests',identity.uid);
  await runTransaction(db,async tx=>{
    const previous=await tx.get(ref);
    if(previous.exists()&&previous.data().status==='pending')return;
    if(previous.exists()&&previous.data().status==='approved')throw fail('La solicitud ya fue aprobada. Revisa tu acceso.');
    tx.set(ref,{uid:identity.uid,email:identity.email.toLowerCase(),displayName:(identity.displayName||identity.email).slice(0,100),requestedRole:'editor',status:'pending',createdAt:previous.exists()?previous.data().createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  });
}
export async function decideAccess(id,approve){
  admin();const ref=doc(db,'accessRequests',id),actor=auth.currentUser;
  await runTransaction(db,async tx=>{
    const snapshot=await tx.get(ref);
    if(!snapshot.exists()||snapshot.data().status!=='pending')throw fail('La solicitud ya fue atendida. Actualiza la lista.',409);
    const item=snapshot.data();
    if(item.email===current.email)throw fail('No puedes aprobar tu propia solicitud.',403);
    const target=staffRef(item.email),person=await tx.get(target);
    if(approve)tx.set(target,{email:item.email,role:person.exists()&&person.data().active&&person.data().role==='admin'?'admin':'editor',active:true});
    tx.update(ref,{status:approve?'approved':'rejected',decidedBy:actor.uid,decidedAt:serverTimestamp(),updatedAt:serverTimestamp()});
    tx.set(doc(collection(db,'audit')),{actor:actor.uid,action:approve?'access.approve':'access.reject',target:item.email,at:serverTimestamp()});
  });
}
async function session(){
  await ready; const identity=auth.currentUser;
  if(!identity)throw fail('Ingresa con Google o con tu correo y contraseña.',401);
  await reload(identity);await identity.getIdToken(true);
  const applicant={id:identity.uid,email:identity.email.toLowerCase(),displayName:identity.displayName||identity.email,emailVerified:identity.emailVerified};
  if(!identity.emailVerified)return {user:null,applicant,accessRequest:null,configured:true};
  const snapshot=await getDoc(staffRef(identity.email));
  if(!snapshot.exists()||!snapshot.data().active){
    const own=await getDoc(doc(db,'accessRequests',identity.uid));observeOwnRequest(identity);
    return {user:null,applicant,accessRequest:own.exists()?own.data():null,configured:true};
  }
  if(accessStop)accessStop();accessStop=null;accessUid=null;
  const person=snapshot.data();
  if(!['admin','editor','viewer'].includes(person.role))throw fail('Permiso no válido.',403);
  current={id:identity.uid,email:identity.email.toLowerCase(),displayName:identity.displayName||identity.email,role:person.role,healthAccess:person.role==='admin'};
  let ownRequest=null;
  if(person.role==='viewer'){const own=await getDoc(doc(db,'accessRequests',identity.uid));ownRequest=own.exists()?own.data():null;observeOwnRequest(identity);}
  return {user:current,accessRequest:ownRequest,configured:true};
}
async function watch(){
  if(unsub.length)return;
  const epoch=generation;
  const guardError=e=>{if(generation===epoch){stop();errorCallback(fail('Acceso interrumpido. Vuelve a ingresar o consulta tus permisos.',e.code==='permission-denied'?403:503));}};
  unsub.push(onSnapshot(staffRef(current.email),s=>{if(generation!==epoch)return;if(!s.exists()||!s.data().active)guardError({code:'permission-denied'});else if(s.data().role!==current?.role){stop();accessCallback();}},guardError));
  if(current.role==='admin')unsub.push(onSnapshot(collection(db,'accessRequests'),snapshot=>{
    if(generation!==epoch)return;requestCache=snapshot.docs.map(d=>({id:d.id,...d.data()}));requestsCallback(requestCache);
  },guardError));
  if(current.role==='admin')await new Promise((resolve,reject)=>{
    unsub.push(onSnapshot(collection(db,'health'),snapshot=>{if(generation!==epoch)return;health=new Map(snapshot.docs.map(d=>[d.id,d.data()]));publish();resolve();},e=>{guardError(e);reject(e);}));
  });
  await new Promise((resolve,reject)=>{
    unsub.push(onSnapshot(collection(db,'students'),snapshot=>{if(generation!==epoch)return;cache=snapshot.docs.map(d=>d.data());publish();resolve();},e=>{guardError(e);reject(e);}));
  });
}
function editor(){if(!current||!['admin','editor'].includes(current.role))throw fail('Necesitas permiso de edición.',403);}
function admin(){if(current?.role!=='admin')throw fail('Solo administración puede gestionar accesos.',403);}
async function save(s,newOnly=false){
  editor();validate(s);if(current.role!=='admin'&&HEALTH_KEYS.some(k=>s[k]))throw fail('Solo administración puede incorporar fichas con información de salud.',403);const identity=auth.currentUser,role=current.role;
  return runTransaction(db,async tx=>{
    const ref=doc(db,'students',s.id),previous=await tx.get(ref);
    if(newOnly&&previous.exists())throw fail('La ficha ya está registrada.',409);
    if(previous.exists()&&s.version!==previous.data().version)throw fail('Otra persona actualizó la ficha. Ciérrala y vuelve a abrirla antes de guardar.',409);
    const old=previous.exists()?previous.data():null;
    const key=documentKey(s),oldKey=old?.documentKey||'';
    const reservation=key?await tx.get(doc(db,'documents',key)):null;
    if(reservation?.exists()&&reservation.data().studentId!==s.id)throw fail('Ya existe una ficha con este documento y año lectivo.',409);
    const now=new Date().toISOString(),saved={...s,fullName:s.fullName.trim(),createdAt:old?.createdAt||now,updatedAt:now,version:(old?.version||0)+1,status:s.status||'active'};
    const {basic,health:medical}=splitStudent(saved);
    tx.set(ref,basic);
    if(role==='admin')tx.set(doc(db,'health',s.id),medical);
    if(key)tx.set(doc(db,'documents',key),{studentId:s.id});
    if(oldKey&&oldKey!==key)tx.delete(doc(db,'documents',oldKey));
    tx.set(doc(db,'audit',`${s.id}_${saved.version}`),{studentId:s.id,version:saved.version,actor:identity.uid,action:old?'update':'create',at:serverTimestamp()});
    return {...basic,...(role==='admin'?medical:{})};
  });
}
export async function request(path,options={}){
  try{
    if(path==='/api/session')return await session();
    if(path==='/api/access-requests'){admin();return {requests:requestCache};}
    if(!current)await session();
    if(path==='/api/students'){await watch();return {students:cache.map(view)};}
    if(path==='/api/staff'){admin();const s=await getDocs(collection(db,'staff'));return {staff:s.docs.map(d=>({id:d.id,email:d.id,...d.data()}))};}
    const payload=options.body?JSON.parse(options.body):{};
    if(path.startsWith('/api/students/'))return {student:await save(payload.student)};
    if(path==='/api/import'){
      editor(); const list=payload.students;
      if(!Array.isArray(list)||!list.length||list.length>500)throw fail('Selecciona entre 1 y 500 fichas.');
      const ids=new Set(cache.map(s=>s.id)),keys=new Set(cache.map(documentKey).filter(Boolean));
      list.forEach(s=>{validate(s);if(current.role!=='admin'&&HEALTH_KEYS.some(k=>s[k]))throw fail('La importación contiene datos de salud. Debe realizarla administración.',403);const k=documentKey(s);if(ids.has(s.id)||(k&&keys.has(k)))throw fail('Hay fichas repetidas en la selección. No se inició la importación.',409);ids.add(s.id);if(k)keys.add(k);});
      const saved=[];
      try{for(const s of list){saved.push(await save(s,true));dataCallback([...cache.filter(r=>!saved.some(a=>a.id===r.id)),...saved]);}}
      catch(e){throw fail(`Se guardaron ${saved.length} de ${list.length} fichas. Las guardadas se conservan. Revisa la lista y reintenta solo las pendientes. ${e.message}`,e.status||400);}
      return {saved:saved.length,students:saved};
    }
    if(path.startsWith('/api/staff/')){
      admin();const email=decodeURIComponent(path.split('/').pop()).trim().toLowerCase();
      if(!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)||!['admin','editor','viewer'].includes(payload.role)||typeof payload.active!=='boolean')throw fail('Revisa el correo y el permiso.');
      if(email===current.email)throw fail('Tu propio permiso se conserva.',403);
      const ref=staffRef(email);
      await runTransaction(db,async tx=>{await tx.get(ref);tx.set(ref,{email,role:payload.role,active:payload.active});tx.set(doc(collection(db,'audit')),{actor:auth.currentUser.uid,action:'staff.update',target:email,at:serverTimestamp()});});
      return {staff:{email,role:payload.role,active:payload.active}};
    }
    throw fail('Operación no disponible.',404);
  }catch(e){if(e.code==='permission-denied')throw fail('Tu cuenta no tiene permiso para esta operación.',403);if(e.code==='unavailable')throw fail('No hay conexión con Firebase. No se guardó el cambio.',503);throw e;}
}
