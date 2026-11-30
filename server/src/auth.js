import jwt from 'jsonwebtoken';
import cfg from './config.js';
import { query } from './db.js';

const COOKIE = 'token';
const USER_SQL = 'SELECT u.*, v.status AS vstatus FROM users u LEFT JOIN verifications v ON v.user_id = u.id WHERE u.id = $1';

export const publicUser = (u) => ({
  id: u.id, role: u.role, name: u.name, company: u.company, email: u.email, phone: u.phone,
  country: u.country, verified: u.verified, verificationStatus: u.vstatus || 'none',
});

export function setSession(res, u) {
  const token = jwt.sign({ id: u.id, tv: u.token_version }, cfg.JWT_SECRET, { algorithm: 'HS256', expiresIn: '7d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: cfg.PROD, maxAge: 7 * 24 * 3600 * 1000, path: '/' });
}
export const clearSession = (res) => res.clearCookie(COOKIE, { path: '/' });

// Renvoie l'utilisateur si la session est valide (jeton signé, version à jour, compte non suspendu)
export async function loadUser(req) {
  let payload;
  try { payload = jwt.verify(req.cookies?.[COOKIE], cfg.JWT_SECRET, { algorithms: ['HS256'] }); } catch { return null; }
  const u = (await query(USER_SQL, [payload.id])).rows[0];
  return u && !u.suspended && u.token_version === payload.tv ? u : null;
}

// roles : undefined | 'client' | ['client','transporteur']
export const requireAuth = (roles) => async (req, res, next) => {
  try {
    const u = await loadUser(req);
    if (!u) return res.status(401).json({ error: 'Non connecté.' });
    if (roles && ![].concat(roles).includes(u.role)) return res.status(403).json({ error: 'Accès non autorisé pour ce type de compte.' });
    req.user = u;
    next();
  } catch (e) { next(e); }
};
