import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cfg from './config.js';

export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
  hsts: cfg.PROD ? { maxAge: 31536000, includeSubDomains: true } : false,
  crossOriginResourcePolicy: { policy: 'same-origin' },
});

// Protection CSRF en plus du cookie SameSite : toute requête qui modifie des données
// envoyée par un navigateur doit venir de notre propre site.
export const originCheck = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // client non navigateur (les navigateurs envoient toujours Origin sur un POST)
  if (!cfg.PROD && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return next(); // développement local uniquement
  try {
    if (new URL(origin).host === req.get('host') || cfg.APP_ORIGINS.includes(origin)) return next();
  } catch { /* origine invalide */ }
  res.status(403).json({ error: 'Origine non autorisée.' });
};

const limiter = (windowMs, limit) => rateLimit({ windowMs, limit, skip: () => process.env.NODE_ENV === 'test', standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de requêtes. Réessayez plus tard.' } });
// Compteurs en mémoire = par instance. Avec plusieurs instances, brancher un store Redis (rate-limit-redis).
export const globalLimiter = limiter(60 * 1000, 300);
export const authLimiter = limiter(15 * 60 * 1000, 30);
export const msgLimiter = limiter(60 * 1000, 40);
export const offerLimiter = limiter(60 * 60 * 1000, 20);
export const uploadLimiter = limiter(60 * 60 * 1000, 10);
