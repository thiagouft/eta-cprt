import { describe, expect, it } from 'vitest';
import { createChlorineReadingSchema } from '../../index.js';

describe('createChlorineReadingSchema', () => {
  it('accepts comma or dot decimal values with valid photoId', () => {
    const resComma = createChlorineReadingSchema.safeParse({
      photoId: '11111111-1111-4111-8111-111111111111',
      result: '1,60',
    });
    expect(resComma.success).toBe(true);
    if (resComma.success) {
      expect(resComma.data.result).toBe(1.6);
    }

    const resDot = createChlorineReadingSchema.safeParse({
      photoId: '11111111-1111-4111-8111-111111111111',
      result: 2.05,
    });
    expect(resDot.success).toBe(true);
  });

  it('rejects missing photoId or negative result', () => {
    expect(
      createChlorineReadingSchema.safeParse({ photoId: '', result: '1.60' }).success,
    ).toBe(false);

    expect(
      createChlorineReadingSchema.safeParse({
        photoId: '11111111-1111-4111-8111-111111111111',
        result: -0.5,
      }).success,
    ).toBe(false);
  });
});
