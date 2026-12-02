import {SECTIONS, normalizeDocument} from './schema.js';
export const HEALTH_KEYS=SECTIONS.find(s=>s.id==='salud').fields.map(f=>f.key);
export const PUBLIC_KEYS=[...SECTIONS.filter(s=>s.id!=='salud').flatMap(s=>s.fields.map(f=>f.key)), 'id','incidents','photoDataUrl','createdAt','updatedAt','status','version'];
export function documentKey(s){return normalizeDocument(s.document)?`${s.schoolYear}_${normalizeDocument(s.document)}`:'';}
export function validate(s){
  if(!s || !/^[A-Za-z0-9_-]{1,128}$/.test(s.id)||!s.fullName?.trim())throw Error('La ficha necesita nombre e identificador válido.');
  if(!Number.isInteger(s.schoolYear)||s.schoolYear<1900||s.schoolYear>2100)throw Error('Revisa el año lectivo.');
  if(s.document && !/^[A-Za-z0-9.\s,\-â€“â€”/]+$/.test(s.document))throw Error('Usa el número del documento, sin el prefijo Â«C.I.Â» ni etiquetas.');
  if(/^(?:C[.\s]*I[.\s]*|CÉDULA|DOCUMENTO)/i.test(s.document||''))throw Error('Escribe el número del documento sin prefijos.');
  if(documentKey(s).length>180)throw Error('Documento demasiado largo.');
  if(new TextEncoder().encode(JSON.stringify(s)).length>600*1024)throw Error('La ficha supera 600 KB. Reduce la foto o las observaciones.');
  if((s.photoDataUrl||'').length>250*1024)throw Error('La foto supera 250 KB.');
  if(!Array.isArray(s.incidents)||s.incidents.length>500)throw Error('Revisa el historial de actuaciones.');
  return s;
}
export function splitStudent(s){
  validate(s);
  return {basic:{...Object.fromEntries(PUBLIC_KEYS.filter(k=>s[k]!==undefined).map(k=>[k,s[k]])), documentKey:documentKey(s)},health:Object.fromEntries(HEALTH_KEYS.map(k=>[k,String(s[k]||'')]))};
}
