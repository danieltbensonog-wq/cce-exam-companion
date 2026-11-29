import {
  normalizeFloorToken,
  validateKtuRegistrationNumber,
  type KtuRegistrationValidation
} from '../../shared/ktu';
import {
  batchCodeFromRegistration,
  courseCodeFromBatch,
  courseCodeFromRegistration,
  normalizeBatchCode
} from '../../shared/batch';

export interface TimetableCandidate {
  courseCode: string | null;
  batchCode: string | null;
  semesterNumber: number | null;
  subjectCode: string;
  subjectName: string;
  examDate: string | null;
  examDay: string | null;
  startTime: string | null;
  endTime: string | null;
  examSession: string | null;
  sourceLine: string;
}

export interface SeatingCandidate {
  registrationNumber: string;
  blockName: string;
  floorNumber: string;
  roomNumber: string;
  examSession: string | null;
  sourceLine: string;
  pageNumber: number;
  departmentName: string | null;
  batchLabel: string | null;
  batchCode: string | null;
  courseCode: string | null;
  registrationValidation: KtuRegistrationValidation;
}

export interface PositionedText {
  text: string;
  x: number;
  y: number;
  pageNumber: number;
}

export interface PositionedPage {
  pageNumber: number;
  items: PositionedText[];
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function normalizeDate(raw: string): string | null {
  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) || raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const [a, b, c] = match.slice(1).map(Number);
  const year = a > 31 ? a : c;
  const month = b;
  const day = a > 31 ? c : a;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function normalizeTime(raw: string): string | null {
  const match = raw.match(/^(\d{1,2})[:.](\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function sessionFromLine(line: string): string | null {
  const upper = line.toUpperCase();
  if (upper.includes('FORENOON') || upper.includes('MORNING') || /\bFN\b/.test(upper)) return 'FORENOON';
  if (upper.includes('AFTERNOON') || /\bAN\b/.test(upper)) return 'AFTERNOON';
  if (upper.includes('EVENING')) return 'EVENING';
  return null;
}

function compactRegistrationToken(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

function ktuMatchStrings(text: string): string[] {
  return text.match(/\b[A-Z]\s*[A-Z]\s*[A-Z]\s*L?\s*\d\s*\d\s*[A-Z]\s*[A-Z]\s*(?:[A-Z]\s*[A-Z]\s*)?\d\s*\d\s*\d\b/gi) || [];
}

export function parseTimetableText(text: string, knownCourseCodes: string[]): TimetableCandidate[] {
  const results: TimetableCandidate[] = [];
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const codes = knownCourseCodes.map((code) => code.toUpperCase());

  for (const line of lines) {
    const subjectMatch = line.match(/\b([A-Z]{2,8}[-/]?\d{2,4}[A-Z]?)\b/i);
    if (!subjectMatch) continue;
    const subjectCode = subjectMatch[1].toUpperCase();

    const dateMatch = line.match(/\b(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/);
    const timeMatches = line.match(/\b(\d{1,2}[:.]\d{2}\s*(?:AM|PM)?)\b/gi) || [];
    const session = sessionFromLine(line);

    if (!dateMatch && timeMatches.length < 2) continue;

    const batchMatch = line.match(/\b(CSD(?:-[A-Z]{2})?|CSDS|CSBS|CED|ECD|EED|MED|CS|CE|EC|EE|ME)\b/i);
    const batchCode = batchMatch ? normalizeBatchCode(batchMatch[1]) : null;
    const courseCode = (batchCode ? courseCodeFromBatch(batchCode) : null)
      || codes.find((code) => new RegExp(`\\b${code}\\b`, 'i').test(line))
      || null;
    const semesterMatch = line.match(/\b(?:S|SEM(?:ESTER)?)\s*[-:#]?\s*(\d{1,2})\b/i);
    const day = DAYS.find((name) => new RegExp(`\\b${name}\\b`, 'i').test(line)) || null;

    let subjectName = line
      .replace(subjectMatch[0], '')
      .replace(dateMatch?.[0] || '__never__', '')
      .replace(timeMatches.join('|'), '')
      .replace(/\b(?:S|SEM(?:ESTER)?)\s*[-:#]?\s*\d{1,2}\b/gi, '')
      .replace(/[,;:|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (subjectName.length < 2) subjectName = subjectCode;

    results.push({
      courseCode,
      batchCode,
      semesterNumber: semesterMatch ? Number(semesterMatch[1]) : null,
      subjectCode,
      subjectName: subjectName.slice(0, 180),
      examDate: dateMatch ? normalizeDate(dateMatch[1]) : null,
      examDay: day,
      startTime: timeMatches[0] ? normalizeTime(timeMatches[0]) : null,
      endTime: timeMatches[1] ? normalizeTime(timeMatches[1]) : null,
      examSession: session,
      sourceLine: line.slice(0, 400)
    });
  }
  return results;
}

export function parseSeatingText(text: string): SeatingCandidate[] {
  const results: SeatingCandidate[] = [];
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let currentHall = { blockName: 'UNKNOWN', floorNumber: '0', roomNumber: 'UNKNOWN' };

  for (const line of lines) {
    if (!/\b(FLOOR|BLOCK|HALL|ROOM)\b/i.test(line)) continue;
    let hallText = line;
    for (const raw of ktuMatchStrings(line)) hallText = hallText.replace(raw, ' ');
    hallText = hallText.replace(/\s+/g, ' ').trim();
    currentHall = parseHall(hallText);
  }

  for (const line of lines) {
    const rawMatches = ktuMatchStrings(line);
    if (!rawMatches.length) continue;

    const firstIndex = line.indexOf(rawMatches[0]);
    const rawBatchLabel = firstIndex >= 0 ? line.slice(0, firstIndex) : '';
    const batchLabel = cleanCellValue(rawBatchLabel) || null;

    for (const raw of rawMatches) {
      const compacted = compactRegistrationToken(raw);
      const validation = validateKtuRegistrationNumber(compacted);
      results.push({
        registrationNumber: validation.normalized || compacted,
        blockName: currentHall.blockName,
        floorNumber: currentHall.floorNumber,
        roomNumber: currentHall.roomNumber,
        examSession: sessionFromLine(line),
        sourceLine: line.slice(0, 400),
        pageNumber: 1,
        departmentName: null,
        batchLabel,
        batchCode: normalizeBatchCode(batchLabel) || batchCodeFromRegistration(compacted),
        courseCode: courseCodeFromRegistration(compacted),
        registrationValidation: validation
      });
    }
  }
  return results;
}

interface TextCell {
  text: string;
  x: number;
}

interface TextRow {
  y: number;
  pageNumber: number;
  cells: TextCell[];
  text: string;
}

type ColumnName = 'batch' | 'registration' | 'hall' | 'course';

interface ColumnMap {
  batch: TextCell;
  registration: TextCell;
  hall: TextCell;
  course?: TextCell;
}

function groupRows(pages: PositionedPage[]): TextRow[] {
  const rows: TextRow[] = [];

  for (const page of pages) {
    const buckets: Array<{ y: number; cells: TextCell[] }> = [];
    const sorted = [...page.items]
      .filter((item) => item.text && item.text.trim())
      .sort((a, b) => b.y - a.y || a.x - b.x);

    for (const item of sorted) {
      let bucket = buckets.find((candidate) => Math.abs(candidate.y - item.y) <= 3);
      if (!bucket) {
        bucket = { y: item.y, cells: [] };
        buckets.push(bucket);
      }
      bucket.cells.push({ text: item.text.trim(), x: item.x });
    }

    for (const bucket of buckets) {
      const cells = bucket.cells.sort((a, b) => a.x - b.x);
      rows.push({
        y: bucket.y,
        pageNumber: page.pageNumber,
        cells,
        text: cells.map((cell) => cell.text).join(' ').replace(/\s+/g, ' ').trim()
      });
    }
  }

  return rows.sort((a, b) => a.pageNumber - b.pageNumber || b.y - a.y);
}

function findHeader(row: TextRow): ColumnMap | null {
  const text = row.text.toUpperCase();
  if (!/\bBATCH\b/.test(text)) return null;
  if (!/\bREG(?:ISTER|\.?)(\s+NO)?\b|\bROLL\b/.test(text)) return null;
  if (!/\bHALL\b/.test(text)) return null;

  const registration = row.cells.find((cell) => /REG|ROLL/i.test(cell.text));
  const hall = row.cells.find((cell) => /\b(HALL|ROOM|VENUE)\b/i.test(cell.text));
  if (!registration || !hall) return null;

  const batch = row.cells.find((cell) => /\b(BATCH|SECTION)\b/i.test(cell.text))
    || row.cells.find((cell) => cell.x < registration.x)
    || { text: '', x: registration.x - 100 };
  const course = row.cells.find((cell) => /\bCOURSE\b/i.test(cell.text));

  return { batch, registration, hall, course };
}

function columnFor(cell: TextCell, map: ColumnMap): ColumnName | null {
  const anchors: Array<{ name: ColumnName; x: number }> = [
    { name: 'batch', x: map.batch.x },
    { name: 'registration', x: map.registration.x },
    { name: 'hall', x: map.hall.x }
  ];
  if (map.course) anchors.push({ name: 'course', x: map.course.x });

  anchors.sort((a, b) => a.x - b.x);
  if (cell.x < anchors[0].x - 40) return anchors[0].name;

  for (let index = 0; index < anchors.length - 1; index += 1) {
    const midpoint = (anchors[index].x + anchors[index + 1].x) / 2;
    if (cell.x >= anchors[index].x - 40 && cell.x < midpoint) return anchors[index].name;
  }
  return anchors[anchors.length - 1].name;
}

function cellText(row: TextRow, column: ColumnName, map: ColumnMap): string {
  return row.cells
    .filter((cell) => columnFor(cell, map) === column)
    .sort((a, b) => a.x - b.x)
    .map((cell) => cell.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function departmentFromRow(row: TextRow): string | null {
  if (/^[-|:=\s]+$/.test(row.text)) return null;
  if (/SLOT\s+ALLOCATION|BATCHWISE|CHRIST\s+COLLEGE\s+OF\s+ENGINEERING/i.test(row.text)) return null;

  const numbered = row.text.match(/^\s*DEPARTMENT\s+\d+\s+OF\s+\d+\s*[-:]\s*(.+)$/i);
  if (numbered?.[1]) return numbered[1].trim().replace(/\s+/g, ' ');

  const named = row.text.match(/\b(?:DEPARTMENT(?:\s+OF)?|BRANCH|DIVISION)\s*[:#-]?\s*([A-Z][A-Z .&'-]{2,80})$/i);
  if (named?.[1]) return named[1].trim().replace(/\s+/g, ' ');

  if (/^[A-Z]{2,8}(?:\s+[A-Z]{2,8})?$/.test(row.text) && !/^(BATCH|HALL|COURSE|REGISTER|EXAM)/i.test(row.text)) {
    return row.text;
  }
  return null;
}

function parseHall(value: string): { blockName: string; floorNumber: string; roomNumber: string } {
  const cleaned = value
    .replace(/\b[A-Z]\s*[A-Z]\s*[A-Z]\s*L?\s*\d\s*\d\s*[A-Z]\s*[A-Z]\s*(?:[A-Z]\s*[A-Z]\s*)?\d\s*\d\s*\d\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const roomMatch = cleaned.match(
    /\b([A-Z][-/]\d{2,4}[A-Z]?|\d{3}[A-Z]?|[A-Z]{1,2}\d{3}[A-Z]?)\b/i
  );
  const room = roomMatch?.[1] && !/^\d{4}$/.test(roomMatch[1]) ? roomMatch[1] : '';

  const floorMatch = cleaned.match(
    /\b(GROUND|FIRST|SECOND|THIRD|FOURTH|FOUTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH|\d{1,2})(?:ST|ND|RD|TH)?\s*FLOOR\b/i
  );
  const numericFloor = cleaned.match(/\bFLOOR\s*[-:#]?\s*([0-9]{1,2})(?:ST|ND|RD|TH)?\b/i);
  const floor = floorMatch?.[1] || numericFloor?.[1] || '';

  const namedCandidate = cleaned.match(/\bBlock\s*[-:#]?\s*([A-Z0-9-]+)/i)?.[1] || '';
  const namedBlock = namedCandidate && namedCandidate !== room && !/^\d/.test(namedCandidate)
    ? namedCandidate
    : '';
  const descriptiveBlock = cleaned.match(
    /\b([A-Z][A-Za-z.']*(?:\s+[A-Z][A-Za-z.']*){0,3}\s+Block)\b/i
  )?.[1];
  const block = namedBlock || descriptiveBlock || '';

  return {
    roomNumber: room.slice(0, 40) || 'UNKNOWN',
    floorNumber: floor ? normalizeFloorToken(floor) : '0',
    blockName: block.slice(0, 80) || 'UNKNOWN'
  };
}

type HallParts = { blockName: string; floorNumber: string; roomNumber: string };

function mergeHall(primary: HallParts, secondary: HallParts): HallParts {
  return {
    roomNumber: primary.roomNumber !== 'UNKNOWN' ? primary.roomNumber : secondary.roomNumber,
    floorNumber: primary.floorNumber !== '0' ? primary.floorNumber : secondary.floorNumber,
    blockName: primary.blockName !== 'UNKNOWN' ? primary.blockName : secondary.blockName
  };
}

interface LogicalSeatingRow {
  pageNumber: number;
  batch: string;
  registration: string;
  hall: string;
  course: string;
  raw: string;
}

function cleanCellValue(value: string): string {
  return value.replace(/\s+/g, ' ').trim().replace(/^[-–—|:\s]+|[-–—|:\s]+$/g, '');
}

function hasCellValue(value: string): boolean {
  return Boolean(cleanCellValue(value));
}

function appendCell(current: string, value: string): string {
  const cleaned = cleanCellValue(value);
  if (!cleaned) return current;
  return current ? `${current} ${cleaned}` : cleaned;
}

export function parseSeatingTable(pages: PositionedPage[]): SeatingCandidate[] {
  const results: SeatingCandidate[] = [];
  const rows = groupRows(pages);
  let currentDepartment: string | null = null;
  let currentPage = 0;
  let columns: ColumnMap | null = null;
  let sessionContext: string | null = null;
  let previousBatch: string | null = null;
  let previousHallText: string | null = null;
  let previousHallParts: HallParts = { blockName: 'UNKNOWN', floorNumber: '0', roomNumber: 'UNKNOWN' };
  let hallContext: HallParts = { blockName: 'UNKNOWN', floorNumber: '0', roomNumber: 'UNKNOWN' };
  let sectionStartIndex = 0;
  let pending: LogicalSeatingRow | null = null;

  const flush = () => {
    if (!pending) return;
    const logical = pending;
    pending = null;

    const batch = cleanCellValue(logical.batch) || previousBatch;
    const registrationText = cleanCellValue(logical.registration);
    const hallText = cleanCellValue(logical.hall);
    const courseText = cleanCellValue(logical.course);
    if (batch) previousBatch = batch;

    let hallParts = parseHall(hallText);
    const hallHasData = hallParts.roomNumber !== 'UNKNOWN'
      || hallParts.floorNumber !== '0'
      || hallParts.blockName !== 'UNKNOWN';
    if (hallHasData) {
      previousHallText = hallText || previousHallText;
      previousHallParts = mergeHall(hallParts, previousHallParts);
    }
    hallParts = mergeHall(parseHall(previousHallText || ''), previousHallParts);
    hallParts = mergeHall(hallParts, hallContext);
    previousHallParts = hallParts;

    const pdfCourseText = hasCellValue(courseText) ? courseText : null;
    const sourceLine = [batch, registrationText, hallText || previousHallText, pdfCourseText]
      .filter((value): value is string => Boolean(value))
      .join(' | ')
      .slice(0, 400);

    for (const raw of ktuMatchStrings(registrationText)) {
      const compacted = compactRegistrationToken(raw);
      const validation = validateKtuRegistrationNumber(compacted);
      results.push({
        registrationNumber: validation.normalized || compacted,
        blockName: hallParts.blockName,
        floorNumber: hallParts.floorNumber,
        roomNumber: hallParts.roomNumber,
        examSession: sessionContext || sessionFromLine(`${logical.raw} ${batch || ''}`),
        sourceLine,
        pageNumber: logical.pageNumber,
        departmentName: currentDepartment,
        batchLabel: batch,
        batchCode: normalizeBatchCode(batch) || batchCodeFromRegistration(compacted),
        courseCode: courseCodeFromRegistration(compacted),
        registrationValidation: validation
      });
    }
  };

  for (const row of rows) {
    if (row.pageNumber !== currentPage) {
      flush();
      currentPage = row.pageNumber;
      columns = null;
    }

    const heading = departmentFromRow(row);
    if (heading) {
      flush();
      for (let index = sectionStartIndex; index < results.length; index += 1) {
        results[index].departmentName = heading;
      }
      currentDepartment = heading;
      sectionStartIndex = results.length;
      columns = null;
      previousBatch = null;
      previousHallText = null;
      previousHallParts = { blockName: 'UNKNOWN', floorNumber: '0', roomNumber: 'UNKNOWN' };
      hallContext = { blockName: 'UNKNOWN', floorNumber: '0', roomNumber: 'UNKNOWN' };
      continue;
    }

    const header = findHeader(row);
    if (header) {
      flush();
      columns = header;
      continue;
    }

    if (/^[-|:=\s]+$/.test(row.text)) continue;

    const session = sessionFromLine(row.text);
    if (session) sessionContext = session;

    const numbers = ktuMatchStrings(row.text);
    const firstMatch = numbers[0];
    const lastMatch = numbers[numbers.length - 1];
    const firstIndex = firstMatch ? row.text.indexOf(firstMatch) : -1;
    const lastIndex = lastMatch ? row.text.lastIndexOf(lastMatch) : -1;
    const prefix = firstIndex >= 0 ? row.text.slice(0, firstIndex) : '';
    const suffix = lastIndex >= 0 ? row.text.slice(lastIndex + lastMatch.length) : '';

    const batchRaw = columns ? cellText(row, 'batch', columns) : prefix;
    const hallRaw = columns ? cellText(row, 'hall', columns) : suffix;
    const courseRaw = columns && columns.course ? cellText(row, 'course', columns) : '';
    const registrationRaw = columns ? cellText(row, 'registration', columns) : numbers.join(', ');
    const hasRowContext = hasCellValue(batchRaw) || hasCellValue(hallRaw) || hasCellValue(courseRaw);

    if (numbers.length && hasRowContext && pending) flush();

    if (numbers.length || pending) {
      if (!pending) {
        pending = { pageNumber: row.pageNumber, batch: '', registration: '', hall: '', course: '', raw: '' };
      }
      pending.batch = appendCell(pending.batch, batchRaw);
      pending.registration = appendCell(pending.registration, numbers.length ? (registrationRaw || numbers.join(', ')) : '');
      pending.hall = appendCell(pending.hall, hallRaw);
      pending.course = appendCell(pending.course, courseRaw);
      pending.raw = pending.raw ? `${pending.raw} ${row.text}` : row.text;
      continue;
    }

    const rowHall = parseHall(row.text);
    if (rowHall.roomNumber !== 'UNKNOWN' || rowHall.floorNumber !== '0' || rowHall.blockName !== 'UNKNOWN') {
      hallContext = mergeHall(hallContext, rowHall);
    }
  }

  flush();
  return results;
}
