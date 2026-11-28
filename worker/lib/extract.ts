export interface TimetableCandidate {
  courseCode: string | null;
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
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function normalizeDate(raw: string): string | null {
  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) || raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const [a, b, c] = match.slice(1).map(Number);
  const year = a > 31 ? a : c;
  const month = a > 31 ? b : b;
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

    // A timetable row must contain at least a date or two times, otherwise it is likely a subject list.
    if (!dateMatch && timeMatches.length < 2) continue;

    const courseCode = codes.find((code) => new RegExp(`\\b${code}\\b`, 'i').test(line)) || null;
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

  for (const line of lines) {
    const regMatch = line.match(/\b([A-Z][A-Z0-9][A-Z0-9/\-_]{3,30})\b/i);
    if (!regMatch) continue;
    const registrationNumber = regMatch[1].toUpperCase();

    const blockMatch = line.match(/\bBlock\s*[-:#]?\s*([A-Z0-9-]+)/i);
    const floorMatch = line.match(/\b(?:Floor|F)\s*[-:#]?\s*([0-9]{1,2})(?:st|nd|rd|th)?\b/i);
    const roomMatch = line.match(/\b(?:Room|R)\s*[-:#]?\s*([A-Z0-9-]+)/i);

    let blockName = blockMatch?.[1] || '';
    let floorNumber = floorMatch?.[1] || '';
    let roomNumber = roomMatch?.[1] || '';

    if (!blockName || !floorNumber || !roomNumber) {
      const tokens = line
        .replace(regMatch[0], '')
        .split(/[\s,;|]+/)
        .filter(Boolean);
      if (!blockName && tokens.length) blockName = tokens.shift()!;
      if (!floorNumber && tokens.length) floorNumber = tokens.shift()!.replace(/\D/g, '') || '0';
      if (!roomNumber && tokens.length) roomNumber = tokens.shift()!;
    }

    results.push({
      registrationNumber,
      blockName: blockName.slice(0, 80) || 'UNKNOWN',
      floorNumber: floorNumber.slice(0, 20) || '0',
      roomNumber: roomNumber.slice(0, 40) || 'UNKNOWN',
      examSession: sessionFromLine(line),
      sourceLine: line.slice(0, 400)
    });
  }
  return results;
}
