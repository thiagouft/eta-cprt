import { describe, expect, it } from 'vitest';
import { calculateConsumption, editTreatmentSchema, startTreatmentSchema } from '../../index.js';

describe('treatment schemas and consumption', () => {
  it('calculates integer consumption accurately', () => {
    expect(calculateConsumption(100, 115)).toBe(15);
    expect(calculateConsumption(500, 500)).toBe(0);
  });

  it('rejects decimal values in hydrometer readings', () => {
    const res = startTreatmentSchema.safeParse({
      initialReading: 3989.8,
      initialPhotoId: '11111111-1111-4111-8111-111111111111',
      readingConfirmed: true,
      popSteps: {},
    });
    expect(res.success).toBe(false);
  });

  it('throws when finalReading is lower than initialReading', () => {
    expect(() => calculateConsumption(200, 150)).toThrow();
  });

  it('rejects startTreatment without operator confirmation', () => {
    const res = startTreatmentSchema.safeParse({
      initialReading: 1234,
      initialPhotoId: '11111111-1111-4111-8111-111111111111',
      readingConfirmed: false,
      popSteps: {},
    });
    expect(res.success).toBe(false);
  });

  it('validates editTreatment finalReading >= initialReading', () => {
    const invalid = editTreatmentSchema.safeParse({ initialReading: 300, finalReading: 250 });
    expect(invalid.success).toBe(false);

    const valid = editTreatmentSchema.safeParse({ initialReading: 300, finalReading: 320 });
    expect(valid.success).toBe(true);
  });
});
