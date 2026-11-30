import { Router } from 'express';
import { query } from '../db.js';
import { loadUser, requireAuth } from '../auth.js';
import { offerLimiter } from '../security.js';
import { GOODS, GOVERNORATES, COUNTRY_CODES } from '../geo.js';
import { ah, TODAY_SQL, uuidParam } from '../util.js';

const r = Router();
uuidParam(r);
const GOV_IDS = new Set(GOVERNORATES.map((g) => g.id));
const COUNTRIES = new Set(COUNTRY_CODES);
const STEP_ROLES = ['depart', 'collecte', 'passage', 'livraison', 'arrivee'];
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Tunis' });

function parseOffer(b = {}) {
  const e = [];
  const direction = ['tn_to_abroad', 'abroad_to_tn'].includes(b.direction) ? b.direction : (e.push('Sens du trajet invalide.'), null);
  const steps = [];
  if (!Array.isArray(b.steps) || b.steps.length < 2 || b.steps.length > 20) e.push('L’itinéraire doit comporter entre 2 et 20 étapes.');
  else b.steps.forEach((s, i) => {
    const n = i + 1;
    const st = { kind: s?.kind, role: s?.role, city: String(s?.city || '').trim().slice(0, 60), remark: String(s?.remark || '').trim().slice(0, 200), datetime: '' };
    if (s?.kind === 'tn') { if (!GOV_IDS.has(s.governorate)) e.push(`Étape ${n} : gouvernorat invalide.`); st.governorate = s.governorate; }
    else if (s?.kind === 'abroad') { if (!COUNTRIES.has(s.country)) e.push(`Étape ${n} : choisissez un pays dans la liste.`); st.country = s.country; }
    else e.push(`Étape ${n} : type invalide.`);
    if (!STEP_ROLES.includes(s?.role)) e.push(`Étape ${n} : rôle invalide.`);
    if (s?.datetime) { if (Number.isNaN(Date.parse(s.datetime))) e.push(`Étape ${n} : date invalide.`); else st.datetime = String(s.datetime).slice(0, 16); }
    steps.push(st);
  });
  if (steps.length) {
    const idx = (k) => steps.map((s, i) => (s.kind === k ? i : -1)).filter((i) => i >= 0);
    const tn = idx('tn'), ab = idx('abroad');
    if (!tn.length || !ab.length) e.push('L’itinéraire doit contenir au moins un gouvernorat tunisien et un pays étranger.');
    else if (direction === 'tn_to_abroad' && Math.max(...tn) > Math.min(...ab)) e.push('Pour « Tunisie → étranger », les étapes tunisiennes doivent venir en premier.');
    else if (direction === 'abroad_to_tn' && Math.max(...ab) > Math.min(...tn)) e.push('Pour « étranger → Tunisie », les étapes tunisiennes doivent venir en dernier.');
  }
  const price = Number(b.pricePerKg), minW = Number(b.minWeight);
  if (!(price > 0 && price <= 100000)) e.push('Le prix du kilo doit être positif.');
  if (!['TND', 'EUR'].includes(b.currency)) e.push('Devise invalide.');
  if (!(minW > 0 && minW <= 100000)) e.push('Le poids minimum doit être positif.');
  let cap = null;
  if (b.capacityKg !== null && b.capacityKg !== '' && b.capacityKg !== undefined) {
    cap = Number(b.capacityKg);
    if (!(cap > 0 && cap <= 1000000)) e.push('Capacité invalide.');
    else if (cap < minW) e.push('La capacité doit être supérieure ou égale au poids minimum.');
  }
  const d = String(b.departureDate || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) e.push('Date de départ invalide.');
  else if (d < today()) e.push('La date de départ ne peut pas être dans le passé.');
  const goods = (Array.isArray(b.goods) ? b.goods : []).filter((g) => GOODS.includes(g));
  const notes = String(b.notes || '').trim().slice(0, 1000);
  return { errors: e, offer: { direction, steps, price, currency: b.currency, minW, cap, d, goods, notes } };
}

const SELECT = `SELECT o.*, t.name AS tname, t.company AS tcompany, t.verified AS tverified, t.suspended AS tsuspended,
  CASE WHEN o.status = 'active' AND o.departure_date < ${TODAY_SQL} THEN 'expired' ELSE o.status END AS eff
  FROM offers o JOIN users t ON t.id = o.transporteur_id`;
const out = (x) => ({
  id: x.id, transporteurId: x.transporteur_id, direction: x.direction, steps: x.steps, pricePerKg: x.price_per_kg, currency: x.currency,
  minWeight: x.min_weight, capacityKg: x.capacity_kg, departureDate: x.departure_date, goods: x.goods, notes: x.notes,
  status: x.eff, createdAt: x.created_at,
  transporteur: { id: x.transporteur_id, name: x.tname, company: x.tcompany, verified: x.tverified },
});

r.post('/offers', offerLimiter, requireAuth('transporteur'), ah(async (req, res) => {
  const { errors, offer: o } = parseOffer(req.body);
  if (errors.length) return res.status(400).json({ error: errors[0], errors: { all: errors } });
  const ins = await query(
    `INSERT INTO offers (transporteur_id, direction, steps, price_per_kg, currency, min_weight, capacity_kg, departure_date, goods, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [req.user.id, o.direction, JSON.stringify(o.steps), o.price, o.currency, o.minW, o.cap, o.d, o.goods, o.notes]);
  const row = (await query(`${SELECT} WHERE o.id = $1`, [ins.rows[0].id])).rows[0];
  res.status(201).json({ offer: out(row) });
}));

// R2 : seules les offres actives, non expirées, de comptes non suspendus ; pagination
r.get('/offers', ah(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  const { rows } = await query(
    `${SELECT} WHERE o.status = 'active' AND o.departure_date >= ${TODAY_SQL} AND NOT t.suspended
     ORDER BY o.departure_date, o.created_at LIMIT $1 OFFSET $2`, [limit, offset]);
  res.json({ offers: rows.map(out), limit, offset });
}));

r.get('/my/offers', requireAuth('transporteur'), ah(async (req, res) => {
  const { rows } = await query(`${SELECT} WHERE o.transporteur_id = $1 ORDER BY o.created_at DESC LIMIT 200`, [req.user.id]);
  res.json({ offers: rows.map(out) });
}));

r.get('/offers/:id', ah(async (req, res) => {
  const x = (await query(`${SELECT} WHERE o.id = $1`, [req.params.id])).rows[0];
  const owner = x && (await loadUser(req))?.id === x.transporteur_id;
  if (!x || (!owner && (x.eff !== 'active' || x.tsuspended))) return res.status(404).json({ error: 'Offre introuvable ou plus disponible.' });
  res.json({ offer: out(x) });
}));

const owned = async (req, res) => {
  const x = (await query('SELECT id FROM offers WHERE id = $1 AND transporteur_id = $2', [req.params.id, req.user.id])).rows[0];
  if (!x) res.status(404).json({ error: 'Offre introuvable.' });
  return !!x;
};
const respond = async (req, res, sql, params) => {
  const u = await query(sql, params);
  if (!u.rowCount) return res.status(400).json({ error: 'Action impossible pour cette offre.' });
  res.json({ offer: out((await query(`${SELECT} WHERE o.id = $1`, [req.params.id])).rows[0]) });
};

r.post('/offers/:id/status', requireAuth('transporteur'), ah(async (req, res) => {
  if (!(await owned(req, res))) return;
  const a = req.body?.action;
  if (a === 'disable') return respond(req, res, `UPDATE offers SET status = 'disabled' WHERE id = $1 AND status = 'active' AND departure_date >= ${TODAY_SQL}`, [req.params.id]);
  if (a === 'enable') return respond(req, res, `UPDATE offers SET status = 'active' WHERE id = $1 AND status = 'disabled' AND departure_date >= ${TODAY_SQL}`, [req.params.id]);
  res.status(400).json({ error: 'Action impossible pour cette offre.' });
}));

// R8 : définitif
r.post('/offers/:id/done', requireAuth('transporteur'), ah(async (req, res) => {
  if (!(await owned(req, res))) return;
  await respond(req, res, `UPDATE offers SET status = 'done', done_at = now() WHERE id = $1 AND status IN ('active','disabled') AND departure_date >= ${TODAY_SQL}`, [req.params.id]);
}));

r.delete('/offers/:id', requireAuth('transporteur'), ah(async (req, res) => {
  if (!(await owned(req, res))) return;
  await query('DELETE FROM offers WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

export default r;
