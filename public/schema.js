export const SECTIONS = [
  {
    id: 'estudiante',
    title: 'Estudiante e inscripción',
    fields: [
      { key: 'fullName', label: 'Nombre completo', type: 'text', wide: true },
      { key: 'document', label: 'Documento del estudiante', type: 'text', help: 'Se conserva el documento tal como se registra, incluidos ceros iniciales.' },
      { key: 'schoolYear', label: 'Año lectivo', type: 'number' },
      { key: 'enrollmentDate', label: 'Fecha de inscripción', type: 'date' },
      { key: 'group', label: 'Grupo asignado', type: 'text' },
      { key: 'shift', label: 'Turno', type: 'select', options: ['Matutino', 'Vespertino', 'Nocturno'] },
      { key: 'plan', label: 'Plan', type: 'select', options: ['EBI PLAN 2026', 'NOC PLAN 2012', 'NOC PLAN 2009'] },
      { key: 'address', label: 'Domicilio', type: 'text', wide: true },
      { key: 'neighborhood', label: 'Barrio', type: 'text' }
    ]
  },
  {
    id: 'responsables',
    title: 'Responsables y convivencia',
    fields: [
      { key: 'motherName', label: 'Nombre de la madre', type: 'text', wide: true },
      { key: 'motherDocument', label: 'Documento de la madre', type: 'text' },
      { key: 'motherPhone', label: 'Teléfono de la madre', type: 'tel' },
      { key: 'fatherName', label: 'Nombre del padre', type: 'text', wide: true },
      { key: 'fatherDocument', label: 'Documento del padre', type: 'text' },
      { key: 'fatherPhone', label: 'Teléfono del padre', type: 'tel' },
      { key: 'guardianName', label: 'Nombre del tutor o referente', type: 'text', wide: true },
      { key: 'guardianDocument', label: 'Documento del tutor o referente', type: 'text' },
      { key: 'guardianPhone', label: 'Teléfono del tutor o referente', type: 'tel' },
      { key: 'livesWith', label: 'Con quién vive', type: 'text', help: 'Puede indicar varios referentes o una situación diferente.' },
      { key: 'siblings', label: 'Hermanos', type: 'select', options: ['SIN HERMANOS', '1 HERMANO', '2 HERMANOS', '+ DE 3 HERMANOS'] },
      { key: 'otherRelative', label: 'Otros convivientes', type: 'text' },
      { key: 'housing', label: 'Vivienda', type: 'select', options: ['CASA PROPIA', 'INQUILINO', 'AGREGADO', 'OTRO'] }
    ]
  },
  {
    id: 'salud',
    title: 'Salud y apoyos',
    fields: [
      { key: 'medicalProvider', label: 'Servicio médico', type: 'select', options: ['ASSE', 'CASMER', 'COMERI', 'OTRO'] },
      { key: 'healthCardStatus', label: 'Carné del adolescente', type: 'select', options: ['Lo presenta con validez', 'Está vencido', 'No tiene Carné Debe tramitarlo'] },
      { key: 'healthCardMonth', label: 'Mes de vencimiento del carné', type: 'select', options: ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'] },
      { key: 'healthCardYear', label: 'Año de vencimiento del carné', type: 'text' },
      { key: 'fitness', label: 'Educación Física', type: 'select', options: ['APTO ED FÍSICA', 'NO APTO ED FÍSICA'] },
      { key: 'reportStatus', label: 'Informe o diagnóstico presentado', type: 'select', options: ['NO', 'SI REALIZADO A + DE 2 AÑOS', 'SI REALIZADO A - DE 2 AÑOS'] },
      { key: 'supportNeeds', label: 'Información de apoyo registrada', type: 'textarea', wide: true, help: 'Registrar únicamente información pertinente para el acompañamiento educativo.' },
      { key: 'controlledMedication', label: 'Medicación controlada', type: 'select', options: ['SI', 'NO'] },
      { key: 'medicationName', label: 'Nombre de la medicación', type: 'text' }
    ]
  },
  {
    id: 'escolaridad',
    title: 'Escolaridad y autorizaciones',
    fields: [
      { key: 'previousOrigin', label: 'Procedencia', type: 'select', options: ['DGEIP (PRIMARIA)', 'DGES (SECUNDARIA)', 'DGETP (UTU)', 'PRIVADO', 'EXTRANJERO'] },
      { key: 'previousYear', label: 'Año de procedencia', type: 'text' },
      { key: 'previousLevel', label: 'Último nivel registrado', type: 'select', options: ['PRIMARIA COMPLETA', 'PRIMERO APROBADO', 'SEGUNDO APROBADO', '1ER MÓDULO P2012', '2DO MÓDULO P2012', 'ESCOLARIDAD EXTRANJERA'] },
      { key: 'flagOath', label: 'Jura de la bandera', type: 'select', options: ['SI', 'NO'] },
      { key: 'imageConsent', label: 'Autorización de imagen', type: 'select', options: ['SI Autoriza', 'NO Autoriza'] },
      { key: 'outingsConsent', label: 'Autorización de salidas didácticas', type: 'select', options: ['SI Autoriza', 'NO Autoriza'] }
    ]
  },
  {
    id: 'seguimiento',
    title: 'Observaciones y seguimiento',
    fields: [
      { key: 'notes', label: 'Observaciones generales', type: 'textarea', wide: true, help: 'No registrar diagnósticos ni medicación aquí. Esa información corresponde a Salud y apoyos, visible solo para administración.' }
    ]
  }
];

export function normalizeText(value) {
  return String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function normalizeDocument(value) {
  return normalizeText(value)
    .toLocaleUpperCase('es')
    .replace(/^(?:C[.\s]*I[.\s]*|CÉDULA(?:\s+DE\s+IDENTIDAD)?|DOCUMENTO)\s*:?\s*(?=\d)/u, '')
    .replace(/[.\s,\-–—/]/g, '');
}

export function emptyStudent(year = 2026) {
  const now = new Date().toISOString();
  const numericYear = Number(year);
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `est-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    schoolYear: Number.isInteger(numericYear) && numericYear >= 1900 && numericYear <= 9999 ? numericYear : 2026,
    fullName: '',
    document: '',
    enrollmentDate: '',
    address: '',
    neighborhood: '',
    group: '',
    shift: '',
    plan: '',
    motherName: '',
    motherDocument: '',
    motherPhone: '',
    fatherName: '',
    fatherDocument: '',
    fatherPhone: '',
    guardianName: '',
    guardianDocument: '',
    guardianPhone: '',
    livesWith: '',
    siblings: '',
    otherRelative: '',
    housing: '',
    medicalProvider: '',
    healthCardStatus: '',
    healthCardMonth: '',
    healthCardYear: '',
    fitness: '',
    reportStatus: '',
    supportNeeds: '',
    controlledMedication: '',
    medicationName: '',
    previousOrigin: '',
    previousYear: '',
    previousLevel: '',
    flagOath: '',
    imageConsent: '',
    outingsConsent: '',
    notes: '',
    incidents: [],
    photoDataUrl: '',
    createdAt: now,
    updatedAt: now,
    status: 'active'
  };
}

export function assessStudent(student) {
  const missing = [];
  const warnings = [];
  const value = key => normalizeText(student?.[key]);
  for (const [key, label] of [
    ['fullName', 'Nombre completo'],
    ['document', 'Documento del estudiante'],
    ['enrollmentDate', 'Fecha de inscripción']
  ]) {
    if (!value(key)) missing.push(label);
  }
  const hasResponsible = ['motherName', 'fatherName', 'guardianName'].some(key => value(key));
  const hasContact = ['motherPhone', 'fatherPhone', 'guardianPhone'].some(key => value(key));
  if (!hasResponsible) missing.push('Nombre de al menos un responsable');
  if (!hasContact) missing.push('Teléfono de al menos un responsable');

  const document = normalizeDocument(student?.document);
  if (document && /^\d+$/u.test(document) && !/^\d{7,8}$/u.test(document)) {
    warnings.push('Revisar el documento del estudiante. Su longitud difiere del formato habitual de cédula uruguaya; puede tratarse de otro documento.');
  }
  if (value('enrollmentDate') && !isCalendarDate(value('enrollmentDate'))) {
    warnings.push('Revisar la fecha de inscripción.');
  }
  if (!value('group')) warnings.push('Grupo pendiente de asignación.');
  if (value('medicationName') && /^no$/iu.test(value('controlledMedication'))) {
    warnings.push('Hay medicación registrada y la respuesta sobre medicación controlada es NO. Revisar ambas entradas.');
  }
  return { missing, warnings, complete: missing.length === 0 };
}

function isCalendarDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
