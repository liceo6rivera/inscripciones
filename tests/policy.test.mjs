import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyStudent} from '../public/schema.js';
import {HEALTH_KEYS,splitStudent,documentKey,validate} from '../public/data-policy.js';
test('salud nunca se mezcla con la ficha general',()=>{
 const s={...emptyStudent(),fullName:'Prueba ficticia',document:'1.234.567-8',medicationName:'Dato ficticio'};
 const {basic,health}=splitStudent(s);
 for(const key of HEALTH_KEYS)assert.equal(Object.hasOwn(basic,key),false);
 assert.equal(health.medicationName,'Dato ficticio');
 assert.equal(documentKey(s),'2026_12345678');
});
test('rechaza años, fotos e identificadores inválidos',()=>{
 const s={...emptyStudent(),fullName:'Prueba'};
 assert.throws(()=>validate({...s,schoolYear:9999}));
 assert.throws(()=>validate({...s,id:'a/b'}));
 assert.throws(()=>validate({...s,photoDataUrl:'x'.repeat(256001)}));
});
