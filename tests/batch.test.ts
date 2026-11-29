import { describe, expect, it } from 'vitest';
import {
  batchCodeFromRegistration,
  courseCodeFromBatch,
  courseCodeFromRegistration,
  normalizeBatchCode
} from '../shared/batch';

describe('batch and course mapping', () => {
  it('maps a two-letter branch code to a course and batch', () => {
    expect(courseCodeFromRegistration('CCE25CE031')).toBe('CE');
    expect(batchCodeFromRegistration('CCE25CE031')).toBe('CED');
  });

  it('maps a specialization branch code to CS with a separate batch', () => {
    expect(courseCodeFromRegistration('CCE25CSBS042')).toBe('CS');
    expect(batchCodeFromRegistration('CCE25CSBS042')).toBe('CSD-BS');
  });

  it('normalizes batch labels from the seating PDF', () => {
    expect(normalizeBatchCode('CSD-DS 2025')).toBe('CSD-DS');
    expect(normalizeBatchCode('CSBS')).toBe('CSD-BS');
    expect(normalizeBatchCode('CSD 2024 B')).toBe('CSD');
  });

  it('keeps every CS batch under course code CS', () => {
    expect(courseCodeFromBatch('CSD')).toBe('CS');
    expect(courseCodeFromBatch('CSD-DS')).toBe('CS');
    expect(courseCodeFromBatch('CSD-BS')).toBe('CS');
  });
});
