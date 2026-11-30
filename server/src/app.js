import express from 'express';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import cfg from './config.js';
import logger from './logger.js';
import { pool } from './db.js';
import { securityHeaders, originCheck, globalLimiter } from './security.js';
import authRoutes from './routes/auth.js';
import chatRoutes from './routes/chat.js';
import verifRoutes from './routes/verification.js';
import adminRoutes from './routes/admin.js';
import offerRoutes from './routes/offers.js';
import miscRoutes from './routes/misc.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', cfg.TRUST_PROXY === 'false' ? false : Number(cfg.TRUST_PROXY) || cfg.TRUST_PROXY);

  app.use(pinoHttp({ logger, genReqId: (req) => req.headers['x-request-id'] || randomUUID(), autoLogging: { ignore: (req) => req.url === '/healthz' || req.url === '/readyz' } }));
  app.use(securityHeaders);

  // Sondes pour l'orchestrateur / le load balancer
  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  app.get('/readyz', async (_req, res) => {
    try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); }
  });

  app.use('/api', globalLimiter, express.json({ limit: '20kb' }), cookieParser(), originCheck);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', verifRoutes, chatRoutes, offerRoutes, miscRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Introuvable.' }));

  // Front React compilé
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'index.html')); });
  }

  // Gestionnaire d'erreurs central : jamais de détail interne côté client
  app.use((err, req, res, _next) => {
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.safe ? err.message : err.type === 'entity.too.large' ? 'Requête trop volumineuse.' : 'Requête invalide.' });
    req.log.error({ err }, 'erreur non gérée');
    res.status(500).json({ error: 'Erreur interne.' });
  });
  return app;
}
