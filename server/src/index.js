import bcrypt from 'bcryptjs';
import cfg from './config.js';
import logger from './logger.js';
import { pool, migrate, query } from './db.js';
import { initStorage } from './storage.js';
import { createApp } from './app.js';

async function seedAdmin() {
  if (!cfg.ADMIN_EMAIL || !cfg.ADMIN_PASSWORD) return logger.warn('Aucun admin créé : définissez ADMIN_EMAIL et ADMIN_PASSWORD');
  const r = await query(
    `INSERT INTO users (role, name, email, password_hash) VALUES ('admin','Administrateur',$1,$2) ON CONFLICT DO NOTHING`,
    [cfg.ADMIN_EMAIL, await bcrypt.hash(cfg.ADMIN_PASSWORD, 12)]);
  if (r.rowCount) logger.info({ email: cfg.ADMIN_EMAIL }, 'compte admin créé');
}

await migrate();
await initStorage();
await seedAdmin();

const server = createApp().listen(cfg.PORT, () => logger.info(`API TransLink sur http://localhost:${cfg.PORT}`));
server.requestTimeout = 30_000;
server.keepAliveTimeout = 65_000; // > timeout d'inactivité des load balancers (60 s)

// Arrêt propre : on termine les requêtes en cours puis on ferme la base
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'arrêt en cours');
  const force = setTimeout(() => process.exit(1), 15_000).unref();
  server.close(async () => { await pool.end().catch(() => {}); clearTimeout(force); process.exit(0); });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (e) => logger.error({ err: e }, 'unhandledRejection'));
process.on('uncaughtException', (e) => { logger.fatal({ err: e }, 'uncaughtException'); shutdown('uncaughtException'); });
