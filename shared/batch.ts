import { validateKtuRegistrationNumber } from './ktu';

export type CourseCode = 'CE' | 'CS' | 'EC' | 'EE' | 'ME';

const BATCH_TO_COURSE: Record<string, CourseCode> = {
  CED: 'CE',
  CSD: 'CS',
  'CSD-DS': 'CS',
  'CSD-BS': 'CS',
  ECD: 'EC',
  EED: 'EE',
  MED: 'ME'
};

const BRANCH_TO_BATCH: Record<string, string> = {
  CE: 'CED',
  CS: 'CSD',
  EC: 'ECD',
  EE: 'EED',
  ME: 'MED',
  CSBS: 'CSD-BS',
  CSDS: 'CSD-DS'
};

const COURSE_TO_BATCH: Record<CourseCode, string> = {
  CE: 'CED',
  CS: 'CSD',
  EC: 'ECD',
  EE: 'EED',
  ME: 'MED'
};

export function normalizeBatchCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!value) return null;

  const withoutYear = value.replace(/(?:19|20)\d{2}[A-Z]?$/, '');
  const candidate = withoutYear || value;

  if (candidate.startsWith('CSD-DS') || candidate === 'CSDS') return 'CSD-DS';
  if (candidate.startsWith('CSD-BS') || candidate === 'CSBS') return 'CSD-BS';
  const fromBranch = BRANCH_TO_BATCH[candidate];
  if (fromBranch) return fromBranch;
  if (BATCH_TO_COURSE[candidate]) return candidate;
  return null;
}

export function courseCodeFromBatch(batchCode: string | null | undefined): CourseCode | null {
  const normalized = normalizeBatchCode(batchCode);
  return normalized ? BATCH_TO_COURSE[normalized] || null : null;
}

export function defaultBatchForCourse(courseCode: CourseCode): string {
  return COURSE_TO_BATCH[courseCode];
}

export function courseCodeFromRegistration(raw: string): CourseCode | null {
  const validation = validateKtuRegistrationNumber(raw);
  const branch = validation.breakdown?.branchCode;
  if (!branch) return null;
  if (branch.length > 2) return branch.startsWith('CS') ? 'CS' : null;
  return BATCH_TO_COURSE[BRANCH_TO_BATCH[branch] || branch] || null;
}

export function batchCodeFromRegistration(raw: string): string | null {
  const validation = validateKtuRegistrationNumber(raw);
  const branch = validation.breakdown?.branchCode;
  if (!branch) return null;
  return normalizeBatchCode(branch);
}
