export interface KtuRegistrationBreakdown {
  collegeCode: string;
  admissionType: 'REGULAR' | 'LATERAL_ENTRY';
  admissionYear: string;
  branchCode: string;
  rollNumber: string;
}

export interface KtuRegistrationValidation {
  valid: boolean;
  normalized: string;
  breakdown?: KtuRegistrationBreakdown;
  error?: string;
}

const KTU_PATTERN = /^([A-Z]{3})(L?)(\d{2})([A-Z]{2})([A-Z]{2})?(\d{3})$/;

const ORDINALS: Record<string, string> = {
  GROUND: '0', FIRST: '1', SECOND: '2', THIRD: '3', FOURTH: '4', FOUTH: '4', FIFTH: '5',
  SIXTH: '6', SEVENTH: '7', EIGHTH: '8', NINTH: '9', TENTH: '10',
  ELEVENTH: '11', TWELFTH: '12', THIRTEENTH: '13', FOURTEENTH: '14',
  FIFTEENTH: '15', SIXTEENTH: '16', SEVENTEENTH: '17', EIGHTEENTH: '18',
  NINETEENTH: '19', TWENTIETH: '20'
};

export function normalizeRegistrationNumber(raw: string): string {
  return raw.trim().toUpperCase();
}

export function validateKtuRegistrationNumber(raw: string): KtuRegistrationValidation {
  const normalized = normalizeRegistrationNumber(raw);

  if (!normalized) return { valid: false, normalized, error: 'Registration number is empty.' };
  if (/\s/.test(normalized)) {
    return { valid: false, normalized, error: 'Spaces are not allowed inside a KTU registration number.' };
  }
  if (/[^A-Z0-9]/.test(normalized)) {
    return { valid: false, normalized, error: 'Only letters A-Z and digits 0-9 are allowed.' };
  }
  if (![10, 11, 12].includes(normalized.length)) {
    return {
      valid: false,
      normalized,
      error: `Must be 10 characters (regular), 11 (lateral entry) or 12 (with specialization code); received ${normalized.length}.`
    };
  }

  const match = normalized.match(KTU_PATTERN);
  if (!match) return { valid: false, normalized, error: explainInvalidKtuNumber(normalized) };

  const [, collegeCode, lateralFlag, admissionYear, baseBranchCode, specializationCode, rollNumber] = match;
  if (rollNumber === '000') {
    return { valid: false, normalized, error: 'Roll number must be between 001 and 999; 000 is not valid.' };
  }

  return {
    valid: true,
    normalized,
    breakdown: {
      collegeCode,
      admissionType: lateralFlag ? 'LATERAL_ENTRY' : 'REGULAR',
      admissionYear,
      branchCode: `${baseBranchCode}${specializationCode || ''}`,
      rollNumber
    }
  };
}

export function formatKtuRegistrationValidation(raw: string): string {
  const result = validateKtuRegistrationNumber(raw);
  if (!result.valid) return `Invalid: ${result.error}`;
  const b = result.breakdown!;
  return `Valid ${result.normalized} — College ${b.collegeCode}, ${
    b.admissionType === 'LATERAL_ENTRY' ? 'Lateral Entry' : 'Regular'
  }, Year ${b.admissionYear}, Branch ${b.branchCode}, Roll ${b.rollNumber}.`;
}

export function normalizeFloorToken(raw: string): string {
  const value = raw.trim().toUpperCase().replace(/\bFLOOR\b/g, '').replace(/[^A-Z0-9]/g, '').trim();
  if (!value) return '';
  if (ORDINALS[value]) return ORDINALS[value];
  if (/^\d+$/.test(value)) return String(Number(value));
  const ordinal = Object.entries(ORDINALS).find(([word]) => value.startsWith(word));
  return ordinal ? ordinal[1] : value;
}

function explainInvalidKtuNumber(value: string): string {
  const lateral = value.length === 11;
  const specialized = value.length === 12;
  if (!/^[A-Z]{3}/.test(value)) return 'First 3 characters must be uppercase college-code letters.';
  if (lateral && value[3] !== 'L') return 'An 11-character number must have L as the 4th character for lateral entry.';
  if (!lateral && value[3] === 'L') return 'The lateral-entry L requires an 11-character number.';

  const yearStart = lateral ? 4 : 3;
  const branchStart = yearStart + 2;
  const specializationStart = branchStart + 2;
  const rollStart = specialized ? specializationStart + 2 : specializationStart;

  if (!/^\d{2}$/.test(value.slice(yearStart, yearStart + 2))) {
    return 'Admission year must be exactly 2 digits after the college code.';
  }
  if (!/^[A-Z]{2}$/.test(value.slice(branchStart, branchStart + 2))) {
    return 'Branch/program code must be exactly 2 uppercase letters.';
  }
  if (specialized && !/^[A-Z]{2}$/.test(value.slice(specializationStart, specializationStart + 2))) {
    return 'Specialization code must be exactly 2 uppercase letters.';
  }

  const roll = value.slice(rollStart, rollStart + 3);
  if (!/^\d{3}$/.test(roll)) return 'Roll number must be exactly 3 digits.';
  if (roll === '000') return 'Roll number must be between 001 and 999; 000 is not valid.';
  return 'Does not match the KTU register-number pattern.';
}
