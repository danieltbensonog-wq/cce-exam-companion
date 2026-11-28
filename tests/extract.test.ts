import { describe, expect, it } from 'vitest';
import { parseSeatingText, parseTimetableText } from '../worker/lib/extract';

describe('PDF text parsers', () => {
  it('parses timetable rows with codes, dates and times', () => {
    const text = [
      'CSE S3 CSE301 Data Structures 2026-01-06 Tuesday 09:30-12:30 FORENOON',
      'ECE S1 ECE101 Circuit Theory 07/01/2026 Wednesday 14:00-17:00 AFTERNOON'
    ].join('\n');
    const rows = parseTimetableText(text, ['CSE', 'ECE']);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      courseCode: 'CSE',
      semesterNumber: 3,
      subjectCode: 'CSE301',
      examDate: '2026-01-06',
      examDay: 'Tuesday',
      startTime: '09:30',
      endTime: '12:30',
      examSession: 'FORENOON'
    });
    expect(rows[1].examDate).toBe('2026-01-07');
  });

  it('skips lines that are clearly not timetable rows', () => {
    const rows = parseTimetableText('CSE301 Data Structures and Algorithms', ['CSE']);
    expect(rows).toHaveLength(0);
  });

  it('parses seating rows and normalises registration numbers', () => {
    const text = 'DEMO-CSE-001 Block A Floor 2 Room A-201';
    const rows = parseSeatingText(text);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      registrationNumber: 'DEMO-CSE-001',
      blockName: 'A',
      floorNumber: '2',
      roomNumber: 'A-201'
    });
  });
});
