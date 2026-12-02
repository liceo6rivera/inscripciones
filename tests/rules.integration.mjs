import {readFileSync} from 'node:fs';
import {test,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,writeBatch,serverTimestamp,updateDoc} from 'firebase/firestore';
import {emptyStudent} from '../public/schema.js';
import {splitStudent} from '../public/data-policy.js';
const env=await initializeTestEnvironment({projectId:'demo-inscripciones',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')}});
await env.clearFirestore();
await env.withSecurityRulesDisabled(async c=>{for(const role of ['admin','editor','viewer'])await setDoc(doc(c.firestore(),'staff',`${role}@example.test`),{email:`${role}@example.test`,role,active:true});});
const db=role=>env.authenticatedContext(role,{email:`${role}@example.test`,email_verified:true}).firestore();
const sample=(id='test-1',document='1.234.567-8')=>({...emptyStudent(),id,fullName:'Prueba ficticia',document,version:1});
function batch(database,s,role='editor',medical=false){
 const b=writeBatch(database),{basic,health}=splitStudent(s);
 b.set(doc(database,'students',s.id),basic);
 if(basic.documentKey)b.set(doc(database,'documents',basic.documentKey),{studentId:s.id});
 if(medical)b.set(doc(database,'health',s.id),health);
 b.set(doc(database,'audit',`${s.id}_${s.version}`),{actor:role,studentId:s.id,version:s.version,at:serverTimestamp(),action:s.version===1?'create':'update'});return b;
}
test('anónimo y funcionario no autorizado no pueden leer',async()=>{
 await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(),'students')));
 await assertFails(getDocs(collection(db('unlisted'),'students')));
});
test('edición exige auditoría y reserva de documento; consulta no escribe',async()=>{
 const s=sample();await assertFails(setDoc(doc(db('editor'),'students',s.id),splitStudent(s).basic));
 await assertFails(batch(db('viewer'),s,'viewer').commit());
 await assertSucceeds(batch(db('editor'),s).commit());
 await assertSucceeds(getDoc(doc(db('viewer'),'students',s.id)));
 await assertFails(batch(db('editor'),sample('duplicate')).commit());
 await assertFails(batch(db('editor'),{...s,document:'999',version:1}).commit());
});
test('salud está separada y no se filtra por permisos de lectura generales',async()=>{
 const s={...sample('medical','9876543'),medicationName:'Ficticio'};
 await assertSucceeds(batch(db('admin'),s,'admin',true).commit());
 await assertFails(getDoc(doc(db('editor'),'health',s.id)));
 await assertFails(getDoc(doc(db('viewer'),'health',s.id)));
 await assertSucceeds(getDoc(doc(db('admin'),'health',s.id)));
 await assertFails(updateDoc(doc(db('editor'),'students','test-1'),{medicationName:'Oculto'}));
});
test('nadie se concede permisos ni desactiva su propia administración',async()=>{
 await assertFails(setDoc(doc(db('unlisted'),'staff','unlisted@example.test'),{email:'unlisted@example.test',active:true,role:'admin'}));
 await assertFails(updateDoc(doc(db('admin'),'staff','admin@example.test'),{active:false}));
 await assertFails(updateDoc(doc(db('editor'),'staff','viewer@example.test'),{role:'admin'}));
 await assertSucceeds(updateDoc(doc(db('admin'),'staff','viewer@example.test'),{active:false}));
 await assertFails(getDoc(doc(db('viewer'),'students','test-1')));
});
test('solicitar edición no permite leer fichas ni autoaprobarse',async()=>{
 const applicant=db('applicant'),ref=doc(applicant,'accessRequests','applicant');
 const pending={uid:'applicant',email:'applicant@example.test',displayName:'Solicitante ficticio',requestedRole:'editor',status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await assertFails(setDoc(doc(applicant,'accessRequests','other'),pending));
 await assertFails(setDoc(ref,{...pending,requestedRole:'admin'}));
 await assertFails(setDoc(ref,{...pending,status:'approved'}));
 await assertSucceeds(setDoc(ref,pending));
 await assertSucceeds(getDoc(ref));
 await assertFails(getDocs(collection(applicant,'accessRequests')));
 await assertFails(getDoc(doc(db('editor'),'accessRequests','applicant')));
 await assertFails(getDoc(doc(applicant,'students','test-1')));
 await assertFails(updateDoc(ref,{status:'approved',decidedBy:'applicant',decidedAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(applicant,'staff','applicant@example.test'),{email:'applicant@example.test',role:'editor',active:true}));
});
test('solo administración puede aprobar junto con el permiso y sin conceder salud',async()=>{
 const admin=db('admin'),ref=doc(admin,'accessRequests','applicant');
 const decision={status:'approved',decidedBy:'admin',decidedAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await assertFails(updateDoc(ref,decision));
 const b=writeBatch(admin);b.set(doc(admin,'staff','applicant@example.test'),{email:'applicant@example.test',role:'editor',active:true});b.update(ref,decision);
 await assertSucceeds(b.commit());
 await assertSucceeds(getDoc(doc(db('applicant'),'students','test-1')));
 await assertFails(getDoc(doc(db('applicant'),'health','medical')));
 await assertFails(updateDoc(ref,{...decision,status:'rejected'}));
});
test('rechazo mantiene acceso cerrado y permite reenviar sin cambiar identidad ni fechas originales',async()=>{
 const applicant=db('rejected'),ref=doc(applicant,'accessRequests','rejected');
 const pending={uid:'rejected',email:'rejected@example.test',displayName:'Otro ejemplo',requestedRole:'editor',status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await setDoc(ref,pending);
 await assertSucceeds(updateDoc(doc(db('admin'),'accessRequests','rejected'),{status:'rejected',decidedBy:'admin',decidedAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(applicant,'students','test-1')));
 const original=(await getDoc(ref)).data();
 await assertFails(setDoc(ref,{...pending,createdAt:original.createdAt,email:'otra@example.test'}));
 await assertSucceeds(setDoc(ref,{...pending,createdAt:original.createdAt}));
});
test('correo sin verificar no puede pedir acceso ni leer solicitudes',async()=>{
 const unverified=env.authenticatedContext('unverified',{email:'unverified@example.test',email_verified:false}).firestore();
 await assertFails(setDoc(doc(unverified,'accessRequests','unverified'),{uid:'unverified',email:'unverified@example.test',displayName:'Ejemplo',requestedRole:'editor',status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(unverified,'accessRequests','unverified')));
});
after(()=>env.cleanup());
