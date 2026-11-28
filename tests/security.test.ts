import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword, generateMfaSecret, verifyTotp } from '../worker/lib/crypto';
import { registrationNumberSchema } from '../worker/lib/validation';

describe('Password hashing', () => {
  it('verifies a correct password and rejects an incorrect one', async () => {
    const hash = await hashPassword('CorrectHorseBattery9');
    expect(hash.startsWith('pbkdf2-sha256$310000$')).toBe(true);
    expect(await verifyPassword('CorrectHorseBattery9', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
    expect(await verifyPassword('anything', 'pbkdf2-sha256$100000$$')).toBe(false);
  });
});

describe('Registration number validation', () => {
  it('normalises case and rejects invalid characters', () => {
    expect(registrationNumberSchema.parse(' demo-cse-001 ')).toBe('DEMO-CSE-001');
    expect(() => registrationNumberSchema.parse('abc$123')).toThrow();
    expect(() => registrationNumberSchema.parse('ab')).toThrow();
  });
});

describe('MFA', () => {
  it('generates a base32 secret and rejects malformed codes', async () => {
    const secret = generateMfaSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(await verifyTotp(secret, '12345')).toBe(false);
  });
});
