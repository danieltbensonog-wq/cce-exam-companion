import { describe, expect, it } from 'vitest';
import { parseSeatingTable, parseSeatingText, parseTimetableText, type PositionedPage } from '../worker/lib/extract';

describe('PDF text parsers', () => {
  it('parses timetable rows with codes, dates and times', () => {
    const text = [
      'CSD S3 CSE301 Data Structures 2026-01-06 Tuesday 09:30-12:30 FORENOON',
      'CSD-DS S3 CSE301 Data Structures 2026-01-07 Wednesday 09:30-12:30 FORENOON',
      'ECD S1 ECE101 Circuit Theory 07/01/2026 Thursday 14:00-17:00 AFTERNOON'
    ].join('\n');
    const rows = parseTimetableText(text, ['CS', 'EC']);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      courseCode: 'CS',
      batchCode: 'CSD',
      semesterNumber: 3,
      subjectCode: 'CSE301',
      examDate: '2026-01-06',
      examDay: 'Tuesday',
      startTime: '09:30',
      endTime: '12:30',
      examSession: 'FORENOON'
    });
    expect(rows[1]).toMatchObject({ courseCode: 'CS', batchCode: 'CSD-DS', examDate: '2026-01-07' });
    expect(rows[2]).toMatchObject({ courseCode: 'EC', batchCode: 'ECD', examDate: '2026-01-07' });
  });

  it('skips lines that are clearly not timetable rows', () => {
    const rows = parseTimetableText('CSE301 Data Structures and Algorithms', ['CS']);
    expect(rows).toHaveLength(0);
  });

  it('parses seating rows and normalises KTU registration numbers', () => {
    const text = 'CCE25CE031 Block A Floor 2 Room A-201';
    const rows = parseSeatingText(text);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      registrationNumber: 'CCE25CE031',
      blockName: 'A',
      floorNumber: '2',
      roomNumber: 'A-201'
    });
    expect(rows[0].registrationValidation.valid).toBe(true);
  });

  it('falls back to spaced register numbers and carries hall context', () => {
    const text = [
      'C C E 2 5 C E 0 3 1, C C E 2 5 C E 0 3 2',
      '401B - Fourth Floor - St. Chavara Block'
    ].join('\n');
    const rows = parseSeatingText(text);
    expect(rows).toHaveLength(2);
    expect(rows[0].registrationNumber).toBe('CCE25CE031');
    expect(rows[1].registrationNumber).toBe('CCE25CE032');
    expect(rows[0].roomNumber).toBe('401B');
    expect(rows[0].floorNumber).toBe('4');
    expect(rows[0].blockName).toBe('St. Chavara Block');
  });

  it('does not treat the word Block as a room number', () => {
    const rows = parseSeatingText('CCE25CE031 Block');
    expect(rows[0]).toMatchObject({
      registrationNumber: 'CCE25CE031',
      roomNumber: 'UNKNOWN',
      floorNumber: '0',
      blockName: 'UNKNOWN'
    });
  });

  it('recovers hall details when the hall column is split', () => {
    const page: PositionedPage = {
      pageNumber: 1,
      items: [
        { text: 'BATCH', x: 0, y: 850, pageNumber: 1 },
        { text: 'Register Numbers', x: 150, y: 850, pageNumber: 1 },
        { text: 'HALL', x: 500, y: 850, pageNumber: 1 },
        { text: 'Block', x: 500, y: 800, pageNumber: 1 },
        { text: 'CCE25CE031', x: 150, y: 800, pageNumber: 1 },
        { text: '401B - Fourth Floor - St. Chavara Block', x: 520, y: 800, pageNumber: 1 }
      ]
    };
    const rows = parseSeatingTable([page]);
    expect(rows[0]).toMatchObject({
      registrationNumber: 'CCE25CE031',
      roomNumber: '401B',
      floorNumber: '4',
      blockName: 'St. Chavara Block'
    });
  });

  it('extracts batch and hall from header-free department-wise rows', () => {
    const page: PositionedPage = {
      pageNumber: 1,
      items: [
        { text: 'COMPUTER SCIENCE', x: 0, y: 900, pageNumber: 1 },
        { text: 'Fourth Floor - St. Chavara Block', x: 0, y: 870, pageNumber: 1 },
        { text: 'CSD', x: 0, y: 800, pageNumber: 1 },
        { text: 'CCE24CS063, CCE24CS064', x: 150, y: 800, pageNumber: 1 },
        { text: '402 -', x: 500, y: 800, pageNumber: 1 },
        { text: 'CCE24CS065', x: 150, y: 770, pageNumber: 1 }
      ]
    };
    const rows = parseSeatingTable([page]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      registrationNumber: 'CCE24CS063',
      departmentName: 'COMPUTER SCIENCE',
      batchLabel: 'CSD',
      batchCode: 'CSD',
      courseCode: 'CS',
      roomNumber: '402',
      floorNumber: '4',
      blockName: 'St. Chavara Block'
    });
    expect(rows[2]).toMatchObject({
      registrationNumber: 'CCE24CS065',
      batchLabel: 'CSD',
      batchCode: 'CSD',
      roomNumber: '402',
      floorNumber: '4',
      blockName: 'St. Chavara Block'
    });
  });

  it('matches the four-column department-wise layout with multi-line hall cells', () => {
    const page: PositionedPage = {
      pageNumber: 1,
      items: [
        { text: 'CHRIST COLLEGE OF ENGINEERING (AUTONOMOUS)', x: 0, y: 1000, pageNumber: 1 },
        { text: '26-27ODDSEM', x: 0, y: 980, pageNumber: 1 },
        { text: '2026-10-13 - Forenoon - Hall Distribution', x: 0, y: 960, pageNumber: 1 },
        { text: 'Department and Batchwise Slot Allocation', x: 0, y: 940, pageNumber: 1 },
        { text: 'Batch', x: 0, y: 900, pageNumber: 1 },
        { text: 'Reg. No', x: 150, y: 900, pageNumber: 1 },
        { text: 'Hall', x: 500, y: 900, pageNumber: 1 },
        { text: 'Course Code', x: 750, y: 900, pageNumber: 1 },
        { text: 'CED 2025', x: 0, y: 850, pageNumber: 1 },
        { text: 'CCE25CE031, CCE25CE032, CCE25CE033, CCE25CE034,', x: 150, y: 850, pageNumber: 1 },
        { text: '401B -', x: 500, y: 850, pageNumber: 1 },
        { text: 'Fouth Floor - St. Chavara Block', x: 500, y: 835, pageNumber: 1 },
        { text: 'CCE25CE002, CCE25CE003', x: 150, y: 790, pageNumber: 1 },
        { text: 'Department 1 of 5 - Civil Engineering', x: 0, y: 100, pageNumber: 1 }
      ]
    };

    const rows = parseSeatingTable([page]);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({
      registrationNumber: 'CCE25CE031',
      departmentName: 'Civil Engineering',
      batchLabel: 'CED 2025',
      batchCode: 'CED',
      courseCode: 'CE',
      roomNumber: '401B',
      floorNumber: '4',
      blockName: 'St. Chavara Block',
      examSession: 'FORENOON'
    });
    expect(rows[2]).toMatchObject({
      registrationNumber: 'CCE25CE033',
      batchLabel: 'CED 2025',
      roomNumber: '401B',
      floorNumber: '4',
      blockName: 'St. Chavara Block'
    });
    expect(rows[4]).toMatchObject({
      registrationNumber: 'CCE25CE002',
      batchLabel: 'CED 2025',
      roomNumber: '401B'
    });
  });

  it('reads batch, comma-separated registration numbers, hall and department from a table', () => {
    const page: PositionedPage = {
      pageNumber: 1,
      items: [
        { text: 'DEPARTMENT OF COMPUTER SCIENCE', x: 0, y: 900, pageNumber: 1 },
        { text: 'BATCH', x: 0, y: 850, pageNumber: 1 },
        { text: 'Register Numbers', x: 150, y: 850, pageNumber: 1 },
        { text: 'HALL', x: 500, y: 850, pageNumber: 1 },
        { text: 'Course Code', x: 750, y: 850, pageNumber: 1 },
        { text: 'CED 2025', x: 0, y: 800, pageNumber: 1 },
        { text: 'CCE25CE031, CCE25CE032, CCE25CE033, CCE25CE034', x: 150, y: 800, pageNumber: 1 },
        { text: '401B - Fourth Floor - St. Chavara Block', x: 500, y: 800, pageNumber: 1 },
        { text: '-', x: 750, y: 800, pageNumber: 1 },
        { text: 'CCE25CE035, CCE25CE036', x: 150, y: 770, pageNumber: 1 }
      ]
    };

    const rows = parseSeatingTable([page]);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({
      registrationNumber: 'CCE25CE031',
      departmentName: 'COMPUTER SCIENCE',
      batchLabel: 'CED 2025',
      batchCode: 'CED',
      courseCode: 'CE',
      roomNumber: '401B',
      floorNumber: '4',
      blockName: 'St. Chavara Block',
      pageNumber: 1
    });
    expect(rows[4].batchLabel).toBe('CED 2025');
    expect(rows[4].roomNumber).toBe('401B');
    expect(rows[5].registrationNumber).toBe('CCE25CE036');
  });
});
