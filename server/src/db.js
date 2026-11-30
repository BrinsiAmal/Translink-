import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';
import cfg from './config.js';
import logger from './logger.js';

pg.types.setTypeParser(1082, (v) => v);          // date -> 'YYYY-MM-DD'
pg.types.setTypeParser(1700, (v) => parseFloat(v)); // numeric -> nombre

export const pool = new pg.Pool({
  connectionString: cfg.DATABASE_URL,
  max: cfg.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 10_000,
  ssl: cfg.PROD && /sslmode=require/.test(cfg.DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
});
pool.on('error', (e) => logger.error({ err: e }, 'erreur du pool PostgreSQL'));

export const query = (text, params) => pool.query(text, params);

// Transaction : commit si la fonction réussit, rollback sinon.
export async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

// Migrations SQL versionnées ; verrou consultatif pour que plusieurs instances ne migrent pas en même temps.
export async function migrate() {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../migrations');
  const c = await pool.connect();
  try {
    await c.query('SELECT pg_advisory_lock(727274)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      await c.query('BEGIN');
      try {
        await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
        await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]);
        await c.query('COMMIT');
        logger.info({ migration: f }, 'migration appliquée');
      } catch (e) { await c.query('ROLLBACK'); throw e; }
    }
  } finally {
    await c.query('SELECT pg_advisory_unlock(727274)').catch(() => {});
    c.release();
  }
}
