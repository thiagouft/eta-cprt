import { eq } from 'drizzle-orm';
import { db, pool } from './index.js';
import { users } from './schema.js';
import { hashPassword } from '../services/password.js';

async function seed() {
  const existing = await db.select().from(users).where(eq(users.username, 'admin')).limit(1);
  if (existing.length === 0) {
    const passwordHash = await hashPassword('admin123');
    await db.insert(users).values({
      username: 'admin',
      name: 'Administrador Master',
      passwordHash,
      role: 'MASTER',
      active: true,
    });
    console.log('Seeded default Master user: admin / admin123');
  } else {
    console.log('Master user "admin" already exists.');
  }
}

seed()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
