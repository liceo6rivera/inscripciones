import * as firebaseBackend from './firebase-backend.js';
import { emptyStudent, normalizeDocument, normalizeText } from './schema.js';

const REFRESH_MS = 12000;
const ROLES = new Set(['admin', 'editor', 'viewer']);

export function validateStudent(student) {
  if (!student || typeof student !== 'object' || Array.isArray(student)) throw new Error('La ficha no es válida.');
  if (!normalizeText(student.fullName)) throw new Error('Escribe el nombre del estudiante.');
  if (!Number.isInteger(student.schoolYear) || student.schoolYear < 1900 || student.schoolYear > 2100) {
    throw new Error('El año lectivo debe ser un número entero entre 1900 y 2100.');
  }
  if (typeof student.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(student.id)) throw new Error('La ficha necesita un identificador válido.');
  return { ...student, fullName: normalizeText(student.fullName) };
}

export function validateEmail(email) {
  const value = normalizeText(email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Escribe un correo electrónico válido.');
  return value;
}

export function documentIdentity(student) {
  const document = normalizeDocument(student.document);
  return document ? `${student.schoolYear}|${document}` : '';
}

export function checkDemoSave(student, records) {
  const valid = validateStudent(student);
  const identity = documentIdentity(valid);
  if (identity && records.some(record => record.id !== valid.id && documentIdentity(record) === identity)) {
    throw new Error('Ya existe una ficha con ese documento y año lectivo. Revisa la inscripción existente.');
  }
  const previous = records.find(record => record.id === valid.id);
  if (previous && (valid.version !== previous.version || valid.updatedAt !== previous.updatedAt)) {
    throw new Error('La ficha cambió desde que la abriste. Vuelve a abrirla antes de guardar.');
  }
  const now = new Date().toISOString();
  return { ...valid, createdAt: previous?.createdAt || valid.createdAt || now, updatedAt: now, version: (previous?.version || 0) + 1 };
}

function exampleStudents() {
  return Array.from({ length: 8 }, (_, index) => ({
    ...emptyStudent(2026),
    id: `ejemplo-${index + 1}`,
    fullName: `Estudiante Ejemplo ${index + 1}`,
    document: `DEMO-${index + 1}`,
    group: ['7°1', '7°2', '7°3', ''][index % 4],
    shift: index % 2 ? 'Vespertino' : 'Matutino',
    plan: 'EBI PLAN 2026',
    enrollmentDate: '2026-12-01',
    guardianName: `Referente Ejemplo ${index + 1}`,
    guardianPhone: index % 3 ? 'Contacto de ejemplo' : '',
    notes: 'Ficha ficticia para explorar el sistema.',
    status: index === 7 ? 'archived' : 'active',
    version: 1
  }));
}

function copy(value) {
  return structuredClone(value);
}

export async function createStore({ onAuth = () => {}, onData = () => {}, onStatus = () => {}, onRequests = () => {} } = {}) {
  let mode = 'signed-out';
  let user = null, applicant = null, accessRequest = null;
  let demoRequests = [{id:'solicitud-ejemplo',uid:'solicitante-ejemplo',email:'funcionario.ejemplo@example.invalid',displayName:'Funcionario de ejemplo',requestedRole:'editor',status:'pending'}];
  let configured = true;
  let students = [];
  let demoRecords = null;
  let demoStaff = [{ email: 'docente.ejemplo@example.invalid', role: 'admin', active: true }];
  let epoch = 0;
  let refreshPromise = null;
  let writing = 0;
  let dataFingerprint = '';

  function status(state, message) {
    onStatus({ state, message });
  }

  function emitAuth() {
    onAuth({ user: user ? copy(user) : null, mode, configured, applicant:applicant?copy(applicant):null, accessRequest:accessRequest?copy(accessRequest):null });
  }

  function emitData() {
    dataFingerprint = JSON.stringify(students);
    onData(copy(students));
  }

  function clearSession() {
    epoch++;
    firebaseBackend.stop();
    user = null;applicant=null;accessRequest=null;onRequests([]);
    students = [];
    mode = 'signed-out';
    emitData();
    emitAuth();
  }

  async function request(path, options = {}) { return firebaseBackend.request(path, options); }

  function report(error) {
    if (error.status === 401 || error.status === 403) clearSession();
    status(error.offline ? 'offline' : 'error', error.message);
  }

  async function refresh() {
    if (mode !== 'cloud' || writing) return;
    if (refreshPromise) return refreshPromise;
    const started = epoch;
    refreshPromise = (async () => {
      try {
        const payload = await request('/api/students');
        if (mode !== 'cloud' || epoch !== started) return;
        if (!Array.isArray(payload.students)) throw new Error('La respuesta de fichas no es válida.');
        students = payload.students;
        if (JSON.stringify(students) !== dataFingerprint) emitData();
        status('connected', 'Datos compartidos actualizados');
      } catch (error) {
        if (mode === 'cloud' && epoch === started) {
          report(error);
        }
      }
    })();
    try { await refreshPromise; } finally { refreshPromise = null; }
  }

  async function loadSession() {
    const started = ++epoch;
    status('loading', 'Comprobando acceso');
    try {
      const payload = await request('/api/session');
      if (epoch !== started || mode === 'demo') return;
      configured = payload.configured !== false;
      const identity = payload.user;applicant=payload.applicant||null;accessRequest=payload.accessRequest||null;
      if(!identity&&applicant){user=null;students=[];mode='waiting';emitData();emitAuth();status('connected','Cuenta sin acceso a las fichas');return;}
      if (!identity || !ROLES.has(identity.role)) {
        clearSession();
        status('error', 'Esta cuenta necesita autorización para acceder a las fichas.');
        return;
      }
      user = identity;
      mode = 'cloud';
      emitAuth();
      await refresh();
    } catch (error) {
      if (epoch !== started || mode === 'demo') return;
      clearSession();
      report(error);
    }
  }

  function requireEditor() {
    if (mode !== 'demo' && (mode !== 'cloud' || !user || !['admin', 'editor'].includes(user.role))) {
      throw new Error('Tu cuenta tiene acceso de consulta. Necesitas permiso de edición.');
    }
  }

  function requireAdmin() {
    if (!user || user.role !== 'admin' || !['demo', 'cloud'].includes(mode)) throw new Error('Solo administración puede gestionar funcionarios.');
  }

  function navigate(path) {
    const anchor = document.createElement('a');
    anchor.href = path;
    anchor.target = '_top';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  }

  async function write(path, method, body) {
    requireEditor();
    const started = ++epoch;
    writing++;
    status('loading', 'Guardando cambios');
    let payload;
    try {
      payload = await request(path, { method, body: JSON.stringify(body) });
    } catch (error) {
      if (epoch === started && mode === 'cloud') report(error);
      throw error;
    } finally {
      writing--;
    }
    if (mode === 'cloud' && epoch === started) {
      const committed = payload.student ? [payload.student] : payload.students;
      if (Array.isArray(committed) && committed.length) {
        const updated = new Map(students.map(student => [student.id, student]));
        for (const student of committed) updated.set(student.id, student);
        students = [...updated.values()];
        emitData();
      }
      if (refreshPromise) await refreshPromise;
      await refresh();
    }
    return payload;
  }

  const store = {
    async login() { try { await firebaseBackend.login(); await loadSession(); } catch(error) { report(error); throw error; } },
    async loginWithPassword(email,password){await firebaseBackend.loginWithPassword(email,password);await loadSession();},
    async register(email,password,name){try{await firebaseBackend.register(email,password,name);}finally{await loadSession();}},
    async verifyEmail(){await firebaseBackend.verifyEmail();},
    async resetPassword(email){await firebaseBackend.resetPassword(email);},
    async requestEditingAccess(){if(mode==='demo')throw new Error('Las solicitudes de ejemplo se revisan desde Administración.');await firebaseBackend.requestEditingAccess();await loadSession();},
    async reviewAccess(id,approve){requireAdmin();if(mode==='demo'){const item=demoRequests.find(r=>r.id===id);if(approve&&item)demoStaff=[...demoStaff.filter(p=>p.email!==item.email),{email:item.email,role:'editor',active:true}];demoRequests=demoRequests.map(r=>r.id===id?{...r,status:approve?'approved':'rejected'}:r);onRequests(copy(demoRequests));return;}await firebaseBackend.decideAccess(id,approve);},
    async reloadAccess(){await loadSession();},
    async logout() {
      if (mode === 'demo') return store.leaveDemo();
      clearSession();
      await firebaseBackend.logout();
    },
    startDemo() {
      firebaseBackend.stop();
      epoch++;
      demoRecords ||= exampleStudents();
      applicant=null;accessRequest=null;onRequests(copy(demoRequests));
      mode = 'demo';
      user = { id: 'ejemplo-admin', email: 'docente.ejemplo@example.invalid', displayName: 'Docente Ejemplo', role: 'admin' };
      students = copy(demoRecords);
      emitAuth();
      emitData();
      status('connected', 'Vista de ejemplo · datos ficticios en memoria');
    },
    async leaveDemo() {
      clearSession();
      await loadSession();
    },
    async saveStudent(student) {
      requireEditor();
      const valid = validateStudent(student);
      if (mode === 'demo') {
        const saved = checkDemoSave(valid, demoRecords);
        demoRecords = [...demoRecords.filter(record => record.id !== saved.id), saved];
        students = copy(demoRecords);
        emitData();
        return copy(saved);
      }
      const payload = await write(`/api/students/${encodeURIComponent(valid.id)}`, 'PUT', { student: valid });
      return payload.student || payload;
    },
    async saveBatch(records) {
      requireEditor();
      if (!Array.isArray(records) || records.length === 0) throw new Error('No hay fichas para importar.');
      const valid = records.map(validateStudent);
      if (mode === 'demo') {
        const existingIds = new Set(demoRecords.map(record => record.id));
        if (valid.some(record => existingIds.has(record.id))) throw new Error('La importación contiene una ficha ya registrada. No se guardó ningún registro.');
        let next = copy(demoRecords);
        const saved = [];
        for (const record of valid) {
          const updated = checkDemoSave(record, next);
          next = [...next.filter(previous => previous.id !== updated.id), updated];
          saved.push(updated);
        }
        demoRecords = next;
        students = copy(next);
        emitData();
        return { students: copy(saved), saved: saved.length };
      }
      return write('/api/import', 'POST', { students: valid });
    },
    async archiveStudent(id, archived = true) {
      const student = students.find(record => record.id === id);
      if (!student) throw new Error('La ficha ya no está disponible. Actualiza el listado.');
      return store.saveStudent({ ...copy(student), status: archived ? 'archived' : 'active' });
    },
    async getStaff() {
      requireAdmin();
      if (mode === 'demo') return copy(demoStaff);
      try {
        const result = await request('/api/staff');
        return result.staff;
      } catch (error) { report(error); throw error; }
    },
    async setStaff(email, role, active = true) {
      requireAdmin();
      const normalized = validateEmail(email);
      if (!ROLES.has(role) || typeof active !== 'boolean') throw new Error('Selecciona un rol válido.');
      if (normalized === user.email?.toLowerCase() && (!active || role !== 'admin')) throw new Error('Conserva tu acceso de administración para evitar quedar fuera del sistema.');
      if (mode === 'demo') {
        const entry = { email: normalized, role, active };
        demoStaff = [...demoStaff.filter(person => person.email !== normalized), entry];
        return copy(entry);
      }
      return write(`/api/staff/${encodeURIComponent(normalized)}`, 'PUT', { role, active });
    },
    getCurrentUser() { return user ? copy(user) : null; },
    getMode() { return mode; },
    refresh
  };

  firebaseBackend.observeAccess(()=>loadSession());
  firebaseBackend.observeRequests(data=>onRequests(copy(data)));
  firebaseBackend.listen(data=>{if(mode==='cloud'){students=data;emitData();}},report);
  setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('online', () => { if (mode === 'signed-out') loadSession(); else refresh(); });
  if (location.hash === '#demo') store.startDemo();
  else await loadSession();
  return store;
}
