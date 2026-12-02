import { emptyStudent, normalizeDocument, normalizeText } from './schema.js';

const CELL_FIELDS = {
  fullName: 'B2',
  document: 'F2',
  address: 'B3',
  neighborhood: 'F3',
  plan: 'F1',
  motherName: 'B4',
  motherDocument: 'D4',
  motherPhone: 'F4',
  fatherName: 'B5',
  fatherDocument: 'D5',
  fatherPhone: 'F5',
  guardianName: 'B6',
  guardianDocument: 'D6',
  guardianPhone: 'F6',
  livesWith: 'C7',
  siblings: 'D7',
  otherRelative: 'E7',
  housing: 'F7',
  medicalProvider: 'B8',
  healthCardStatus: 'D8',
  healthCardMonth: 'E8',
  healthCardYear: 'F8',
  fitness: 'G8',
  reportStatus: 'B9',
  supportNeeds: 'C9',
  controlledMedication: 'E9',
  medicationName: 'G9',
  previousOrigin: 'C10',
  previousYear: 'D10',
  previousLevel: 'E10',
  flagOath: 'G10',
  imageConsent: 'B11',
  outingsConsent: 'D11',
  notes: 'B12'
};

export async function parseImportFile(file, year = 2026) {
  const extension = String(file?.name ?? '').split('.').pop().toLowerCase();
  if (extension === 'json') return importJson(await file.text(), year);
  if (extension !== 'xlsx') throw new Error('Selecciona una planilla .xlsx o un respaldo .json.');

  const XLSX = globalThis.XLSX;
  if (!XLSX?.read) throw new Error('No se pudo cargar el lector de planillas. Vuelve a abrir la página e intenta de nuevo.');
  let workbook;
  try {
    workbook = XLSX.read(await file.arrayBuffer(), {
      type: 'array',
      cellDates: false,
      cellNF: true,
      cellText: true
    });
  } catch {
    throw new Error('No se pudo leer la planilla. Verifica que sea un archivo .xlsx válido.');
  }

  const students = [];
  const warnings = [];
  let skipped = 0;
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const source = `Pestaña «${sheetName}»`;
    const fullName = cellText(sheet?.B2);
    if (isEmptyName(fullName)) {
      skipped++;
      continue;
    }
    const student = emptyStudent(year);
    for (const [field, address] of Object.entries(CELL_FIELDS)) {
      student[field] = cellText(sheet[address]);
      if (sheet[address]?.t === 'e') warnings.push(`${source} · ${address} contiene un error de planilla que debe revisarse.`);
    }
    student.group = ['G11', 'D1', 'C1']
      .map(address => cellText(sheet[address]))
      .find(value => value && !isFieldLabel(value)) ?? '';

    const date = importDate(sheet.G2, XLSX, workbook);
    student.enrollmentDate = date.value;
    if (date.warning) {
      warnings.push(`${source} · G2: ${date.warning}`);
      preserveSourceDate(student, 'Fecha de inscripción', date.original);
    }
    if (date.value && Number(date.value.slice(0, 4)) !== student.schoolYear) {
      warnings.push(`${source} · La fecha de inscripción corresponde a otro año. Se conserva la fecha original y el año lectivo seleccionado.`);
    }

    for (let row = 16; row <= 23; row++) {
      const dateCell = sheet[`A${row}`];
      const observation = cellText(sheet[`B${row}`]);
      const teacher = cellText(sheet[`F${row}`]);
      const guardianSignature = cellText(sheet[`G${row}`]);
      if (!cellText(dateCell) && !observation && !teacher && !guardianSignature) continue;
      const incidentDate = importDate(dateCell, XLSX, workbook);
      if (incidentDate.warning) {
        warnings.push(`${source} · A${row}: ${incidentDate.warning}`);
        preserveSourceDate(student, `Fecha de seguimiento de la fila ${row}`, incidentDate.original);
      }
      student.incidents.push({
        id: `${student.id}-seguimiento-${row}`,
        date: incidentDate.value,
        observation,
        teacher,
        guardianSignature
      });
    }
    if (fold(sheetName) !== fold(fullName)) {
      warnings.push(`${source} · El nombre de la pestaña difiere de B2. Se importó el nombre de B2.`);
    }
    checkDocument(student, source, warnings);
    students.push(student);
  }
  if (skipped) warnings.push(`Se omitieron ${skipped} pestañas sin nombre de estudiante en B2 o con un nombre de plantilla.`);
  warnDuplicates(students, warnings);
  return { students, skipped, warnings };
}

function cellText(cell) {
  if (!cell || cell.v === undefined || cell.v === null) return '';
  if (typeof cell.v === 'string') return cell.v.normalize('NFC').trim();
  if (typeof cell.v === 'boolean') return cell.v ? 'SI' : 'NO';
  if (cell.v instanceof Date) return Number.isNaN(cell.v.getTime()) ? 'Fecha inválida' : cell.v.toISOString();
  if (typeof cell.v === 'number') {
    const formatted = typeof cell.w === 'string' ? cell.w.trim() : '';
    // Prefer display formatting for numeric identifiers, including leading zero masks.
    if (formatted && !/[eE][+-]?\d+/u.test(formatted)) return formatted;
    return String(cell.v);
  }
  return String(cell.v).trim();
}

function fold(value) {
  return normalizeText(value).normalize('NFD').replace(/\p{M}/gu, '').toLocaleUpperCase('es');
}

function isEmptyName(value) {
  const name = fold(value);
  return !name || /^(?:NOMBRE(?: COMPLETO)?(?: DEL ESTUDIANTE)?|ESTUDIANTE|MODELO|PLANTILLA|NOMBRE Y APELLIDO(?:S)?)[:\s.]*$/u.test(name);
}

function isFieldLabel(value) {
  return /^(?:GRUPO(?:\s|$)|GRUPO DESIGNADO|PLAN(?:\s|$)|FICHA DEL ESTUDIANTE|FECHA DE INSCRIPCION)/u.test(fold(value));
}

function calendarDate(year, month, day) {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function importDate(cell, XLSX, workbook) {
  const raw = cell?.v;
  const original = cellText(cell);
  if (raw === null || raw === undefined || original === '') return { value: '', original: '' };
  if (cell.t === 'e') {
    return { value: '', original, warning: `La celda de fecha contiene un error de planilla («${original}»). Revisar antes de confirmar la importación.` };
  }
  let value = '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    value = calendarDate(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate());
  } else if (typeof raw === 'number' && Number.isFinite(raw) && XLSX?.SSF?.parse_date_code) {
    const date = XLSX.SSF.parse_date_code(raw, { date1904: Boolean(workbook?.Workbook?.WBProps?.date1904) });
    if (date) value = calendarDate(date.y, date.m, date.d);
  } else if (typeof raw === 'string' && cell.t !== 'e') {
    const text = raw.trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}.*)?$/u.exec(text);
    const local = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/u.exec(text);
    if (iso) value = calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (local) value = calendarDate(Number(local[3]), Number(local[2]), Number(local[1]));
  }
  return value
    ? { value, original }
    : { value: '', original, warning: `Fecha no válida o no interpretable («${original}»). Revisar antes de confirmar la importación.` };
}

function preserveSourceDate(student, label, original) {
  const note = `${label} en el archivo original: ${original}. Pendiente de revisión.`;
  student.notes = [student.notes, note].filter(Boolean).join('\n');
}

function checkDocument(student, source, warnings) {
  const document = normalizeDocument(student.document);
  if (document && /^\d+$/u.test(document) && !/^\d{7,8}$/u.test(document)) {
    warnings.push(`${source} · Revisar el formato del documento. Se conservó su valor original y no se corrigieron dígitos.`);
  }
}

function warnDuplicates(students, warnings) {
  const documents = new Map();
  const identities = new Map();
  for (const student of students) {
    const document = normalizeDocument(student.document);
    if (document) {
      if (!documents.has(document)) documents.set(document, []);
      documents.get(document).push(student);
    }
    if (!identities.has(student.id)) identities.set(student.id, []);
    identities.get(student.id).push(student);
  }
  for (const matches of documents.values()) {
    if (matches.length > 1) warnings.push(`Documento repetido en ${matches.length} fichas: ${matches.map(student => student.fullName).join(' / ')}. Se conservan las fichas por separado para su revisión.`);
  }
  for (const matches of identities.values()) {
    if (matches.length > 1) warnings.push(`Identificador interno repetido en el respaldo: ${matches.map(student => student.fullName).join(' / ')}. Revisar antes de importar; no se fusionaron registros.`);
  }
}

function importJson(text, year) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('No se pudo leer el respaldo. El archivo JSON no es válido.');
  }
  const records = Array.isArray(parsed) ? parsed : parsed?.students;
  if (!Array.isArray(records)) throw new Error('El respaldo debe contener una lista de estudiantes o una propiedad «students» con esa lista.');

  const students = [];
  const warnings = [];
  let skipped = 0;
  for (const [index, record] of records.entries()) {
    if (!record || typeof record !== 'object' || Array.isArray(record) || isEmptyName(record.fullName)) {
      skipped++;
      continue;
    }
    const student = emptyStudent(year);
    const source = `Registro ${index + 1} («${normalizeText(record.fullName)}»)`;
    for (const key of Object.keys(student)) {
      if (['schoolYear', 'incidents', 'photoDataUrl', 'status'].includes(key)) continue;
      if (record[key] !== null && record[key] !== undefined) student[key] = String(record[key]).normalize('NFC').trim();
    }
    const savedYear = Number(record.schoolYear);
    if (Number.isInteger(savedYear) && savedYear >= 1900 && savedYear <= 9999) student.schoolYear = savedYear;
    student.status = record.status === 'archived' ? 'archived' : 'active';
    if (!student.id) student.id = emptyStudent(year).id;
    for (const key of ['createdAt', 'updatedAt']) {
      if (Number.isNaN(Date.parse(student[key]))) {
        student[key] = new Date().toISOString();
        warnings.push(`${source} · La fecha interna ${key} no era válida y se actualizó al momento de la importación.`);
      }
    }
    const date = importDate({ v: student.enrollmentDate, t: 's' });
    student.enrollmentDate = date.value;
    if (date.warning) {
      warnings.push(`${source} · ${date.warning}`);
      preserveSourceDate(student, 'Fecha de inscripción', date.original);
    }
    if (typeof record.photoDataUrl === 'string' && /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z\d+/=\s]+$/iu.test(record.photoDataUrl)) {
      student.photoDataUrl = record.photoDataUrl;
    } else if (record.photoDataUrl) {
      warnings.push(`${source} · La foto no tiene un formato de imagen válido para el respaldo.`);
    }
    if (Array.isArray(record.incidents)) {
      for (const [incidentIndex, incident] of record.incidents.entries()) {
        if (!incident || typeof incident !== 'object' || Array.isArray(incident)) {
          warnings.push(`${source} · Se omitió una entrada de seguimiento sin formato válido.`);
          continue;
        }
        const incidentDate = importDate({ v: incident.date ?? '', t: 's' });
        if (incidentDate.warning) {
          warnings.push(`${source} · Seguimiento ${incidentIndex + 1}: ${incidentDate.warning}`);
          preserveSourceDate(student, `Fecha de seguimiento ${incidentIndex + 1}`, incidentDate.original);
        }
        student.incidents.push({
          id: String(incident.id || `${student.id}-seguimiento-${incidentIndex + 1}`),
          date: incidentDate.value,
          observation: String(incident.observation ?? ''),
          teacher: String(incident.teacher ?? ''),
          guardianSignature: String(incident.guardianSignature ?? '')
        });
      }
    }
    checkDocument(student, source, warnings);
    students.push(student);
  }
  if (skipped) warnings.push(`Se omitieron ${skipped} registros sin un nombre de estudiante válido.`);
  warnDuplicates(students, warnings);
  return { students, skipped, warnings };
}
