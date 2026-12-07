import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../services/password.js';

describe('password hashing', () => {
  it('hashes and verifies passwords safely', async () => {
    const hash = await hashPassword('segredo123');
    expect(await verifyPassword('segredo123', hash)).toBe(true);
    expect(await verifyPassword('errada', hash)).toBe(false);
  });
});
