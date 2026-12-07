import { describe, expect, it } from 'vitest';
import { normalizePlate, plateSchema } from '../../index.js';

describe('water truck plate validation', () => {
  it('normalizes and accepts old and Mercosul plates', () => {
    expect(normalizePlate('abc-1234')).toBe('ABC1234');
    expect(plateSchema.parse('abc-1234')).toBe('ABC1234');
    expect(plateSchema.parse('qwe1r23')).toBe('QWE1R23');
  });

  it('rejects malformed plates', () => {
    expect(plateSchema.safeParse('1234567').success).toBe(false);
    expect(plateSchema.safeParse('AB12').success).toBe(false);
  });
});
