import pg from 'pg';
import { env } from '../config/env.js';

async function ensureDatabase() {
  const url = new URL(env.DATABASE_URL);
  const dbName = url.pathname.replace(/^\//, '') || 'controle_eta';

  const adminUrl = new URL(env.DATABASE_URL);
  adminUrl.pathname = '/postgres';

  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();

  try {
    const res = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (res.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName.replace(/"/g, '')}"`);
      console.log(`Database "${dbName}" created.`);
    } else {
      console.log(`Database "${dbName}" already exists.`);
    }
  } finally {
    await client.end();
  }
}

ensureDatabase().catch((err) => {
  console.error('Failed to ensure database:', err);
  process.exit(1);
});
