import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { clearSession, loadUser, publicUser, requireAuth, setSession } from '../auth.js';
import { authLimiter } from '../security.js';
import { ah, EMAIL_RE, PHONE_RE } from '../util.js';

const r = Router();
const DUMMY_HASH = bcrypt.hashSync('mot-de-passe-factice', 12); // temps de réponse identique si l'email n'existe pas
const LOGIN_ERR = 'Email ou mot de passe incorrect, ou compte temporairement verrouillé après plusieurs échecs.';

r.post('/register', authLimiter, ah(async (req, res) => {
  const { role, name = '', company = '', email = '', phone = '', country = '', password = '' } = req.body || {};
  const errors = {};
  if (!['client', 'transporteur'].includes(role)) errors.role = 'Choisissez client ou transporteur.';
  if (name.trim().length < 2 || name.length > 100) errors.name = 'Nom requis (100 caractères max).';
  if (!EMAIL_RE.test(email) || email.length > 254) errors.email = 'Email invalide.';
  if (typeof password !== 'string' || password.length < 10 || password.length > 72) errors.password = '10 à 72 caractères.';
  else if (password.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length >= 4) errors.password = 'Ne reprenez pas votre email dans le mot de passe.';
  if (role === 'transporteur' && !PHONE_RE.test(phone)) errors.phone = 'Téléphone requis pour un transporteur.';
  if (company.length > 100 || country.length > 60 || phone.length > 20) errors.name = 'Champ trop long.';
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Vérifiez le formulaire.', errors });

  const hash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await query(
      `INSERT INTO users (role, name, company, email, phone, country, password_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [role, name.trim(), company.trim(), email.trim().toLowerCase(), phone.trim(), country.trim(), hash]);
    setSession(res, rows[0]);
    res.status(201).json({ user: publicUser(rows[0]) });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Cet email est déjà utilisé.', errors: { email: 'Email déjà utilisé.' } });
    throw e;
  }
}));

r.post('/login', authLimiter, ah(async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || password.length > 200) return res.status(401).json({ error: LOGIN_ERR });
  const u = (await query('SELECT * FROM users WHERE lower(email) = lower($1)', [email.trim()])).rows[0];
  const locked = u?.locked_until && new Date(u.locked_until) > new Date();
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok || locked || u.suspended) {
    if (u && !ok && !locked) { // verrouillage de 15 min après 5 échecs
      await query(`UPDATE users SET
        failed_logins = CASE WHEN failed_logins + 1 >= 5 THEN 0 ELSE failed_logins + 1 END,
        locked_until  = CASE WHEN failed_logins + 1 >= 5 THEN now() + interval '15 minutes' ELSE locked_until END
        WHERE id = $1`, [u.id]);
    }
    return res.status(401).json({ error: LOGIN_ERR });
  }
  if (u.failed_logins || u.locked_until) await query('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1', [u.id]);
  const full = await loadUserById(u.id);
  setSession(res, full);
  res.json({ user: publicUser(full) });
}));

const loadUserById = async (id) => (await query('SELECT u.*, v.status AS vstatus FROM users u LEFT JOIN verifications v ON v.user_id = u.id WHERE u.id = $1', [id])).rows[0];

r.post('/logout', (_req, res) => { clearSession(res); res.json({ ok: true }); });

// Déconnecte tous les appareils (révoque tous les jetons en circulation)
r.post('/logout-all', requireAuth(), ah(async (req, res) => {
  await query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [req.user.id]);
  clearSession(res);
  res.json({ ok: true });
}));

r.get('/me', ah(async (req, res) => {
  const u = await loadUser(req);
  if (!u) return res.status(401).json({ error: 'Non connecté.' });
  res.json({ user: publicUser(u) });
}));

export default r;
