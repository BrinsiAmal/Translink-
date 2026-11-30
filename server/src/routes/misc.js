import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';
import { GOODS, GOVERNORATES, COUNTRY_CODES } from '../geo.js';
import { ah, TODAY_SQL } from '../util.js';

const r = Router();

r.get('/geo', (_req, res) => { res.set('Cache-Control', 'public, max-age=86400'); res.json({ governorates: GOVERNORATES, countries: COUNTRY_CODES, goods: GOODS }); });

// Annuaire public (vérifiés en premier) ; comptes suspendus masqués
r.get('/transporteurs', ah(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, name, company, country, verified FROM users WHERE role = 'transporteur' AND NOT suspended
     ORDER BY verified DESC, created_at DESC LIMIT 200`);
  res.json({ transporteurs: rows });
}));

r.get('/transporteur/dashboard', requireAuth('transporteur'), ah(async (req, res) => {
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE status = 'active' AND departure_date >= ${TODAY_SQL})::int AS offres,
            count(*) FILTER (WHERE status = 'done')::int AS done
     FROM offers WHERE transporteur_id = $1`, [req.user.id]);
  const m = await query(
    `SELECT count(*)::int AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE (c.client_id = $1 OR c.transporteur_id = $1) AND m.sender_id <> $1 AND m.read_at IS NULL`, [req.user.id]);
  res.json({ stats: { offres: rows[0].offres, messages: m.rows[0].n, objectifsAtteints: rows[0].done } });
}));

r.get('/client/dashboard', requireAuth('client'), ah(async (req, res) => {
  const m = await query(
    `SELECT count(*)::int AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE (c.client_id = $1 OR c.transporteur_id = $1) AND m.sender_id <> $1 AND m.read_at IS NULL`, [req.user.id]);
  res.json({ stats: { favoris: 0, messages: m.rows[0].n } });
}));

export default r;
