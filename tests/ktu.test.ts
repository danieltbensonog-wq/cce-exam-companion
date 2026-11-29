import { describe, expect, it } from 'vitest';
import { formatKtuRegistrationValidation, normalizeFloorToken, validateKtuRegistrationNumber } from '../shared/ktu';

describe('KTU registration number validation', () => {
  it('normalises lowercase and surrounding whitespace', () => {
    const result = validateKtuRegistrationNumber('  tve22cs001  ');
    expect(result.valid).toBe(true);
    expect(result.normalized).toBe('TVE22CS001');
  });

  it('breaks down a regular admission number', () => {
    const result = validateKtuRegistrationNumber('TVE22CS001');
    expect(result.breakdown).toEqual({
      collegeCode: 'TVE',
      admissionType: 'REGULAR',
      admissionYear: '22',
      branchCode: 'CS',
      rollNumber: '001'
    });
  });

  it('accepts a specialization code before the roll number', () => {
    const result = validateKtuRegistrationNumber('CCE25CSBS042');
    expect(result.valid).toBe(true);
    expect(result.breakdown).toMatchObject({ branchCode: 'CSBS', rollNumber: '042' });
  });

  it('normalises the document spelling Fouth as floor four', () => {
    expect(normalizeFloorToken('Fouth Floor')).toBe('4');
  });

  it('accepts lateral entry with L after the college code', () => {
    const result = validateKtuRegistrationNumber('TVEL22CS045');
    expect(result.valid).toBe(true);
    expect(result.breakdown?.admissionType).toBe('LATERAL_ENTRY');
  });

  it('rejects roll number 000', () => {
    const result = validateKtuRegistrationNumber('TVE22CS000');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('001 and 999');
  });

  it('explains an invalid length', () => {
    const result = validateKtuRegistrationNumber('TVE2CS001');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('10 characters');
  });

  it('formats a readable confirmation', () => {
    expect(formatKtuRegistrationValidation('tve22cs001')).toContain('College TVE');
  });
});
