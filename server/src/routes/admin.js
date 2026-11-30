import { Router } from 'express';
import { query, tx } from '../db.js';
import { requireAuth } from '../auth.js';
import { storage } from '../storage.js';
import { ah, audit, uuidParam } from '../util.js';

const r = Router();
uuidParam(r);
r.use(requireAuth('admin'));
const COL = { cin: 'file_cin', permis: 'file_permis', photo: 'file_photo' };

r.get('/verifications', ah(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, v.status, v.company_name, v.car_serial, v.phone, v.reason, v.submitted_at, v.reviewed_at
     FROM verifications v JOIN users u ON u.id = v.user_id WHERE v.status = $1 ORDER BY v.submitted_at LIMIT 100`, [status]);
  res.json({ items: rows.map((x) => ({
    id: x.id, name: x.name, email: x.email, status: x.status, companyName: x.company_name, carSerial: x.car_serial,
    phone: x.phone, reason: x.reason, submittedAt: x.submitted_at, reviewedAt: x.reviewed_at,
  })) });
}));

// Chaque consultation d'un document est tracée (données personnelles sensibles)
r.get('/verifications/:id/files/:kind', ah(async (req, res) => {
  const col = COL[req.params.kind];
  if (!col) return res.sendStatus(404);
  const v = (await query(`SELECT ${col} AS k FROM verifications WHERE user_id = $1`, [req.params.id])).rows[0];
  if (!v) return res.sendStatus(404);
  await audit({ query }, req.user.id, 'document.view', req.params.id, { kind: req.params.kind });
  const buf = await storage.get(v.k);
  res.set({ 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline' });
  res.send(buf);
}));

r.post('/verifications/:id', ah(async (req, res) => {
  const { decision, reason = '' } = req.body || {};
  const approve = decision === 'approve';
  if (!approve && !(decision === 'reject' && String(reason).trim())) return res.status(400).json({ error: 'Décision invalide (un motif est obligatoire pour refuser).' });
  const done = await tx(async (c) => {
    const u = await c.query(
      `UPDATE verifications SET status = $2, reason = $3, reviewed_at = now() WHERE user_id = $1 AND status = 'pending' RETURNING user_id`,
      [req.params.id, approve ? 'approved' : 'rejected', approve ? '' : String(reason).trim().slice(0, 300)]);
    if (!u.rowCount) return false;
    await c.query('UPDATE users SET verified = $2 WHERE id = $1', [req.params.id, approve]);
    await audit(c, req.user.id, approve ? 'verification.approve' : 'verification.reject', req.params.id, { reason: approve ? undefined : String(reason).slice(0, 300) });
    return true;
  });
  if (!done) return res.status(404).json({ error: 'Dossier introuvable ou déjà traité.' });
  res.json({ ok: true });
}));

// Modération : suspendre / réactiver un compte (coupe aussi ses sessions)
r.post('/users/:id/suspend', ah(async (req, res) => {
  const suspended = req.body?.suspended === true;
  const done = await tx(async (c) => {
    const u = await c.query(`UPDATE users SET suspended = $2, token_version = token_version + 1 WHERE id = $1 AND role <> 'admin' RETURNING id`, [req.params.id, suspended]);
    if (!u.rowCount) return false;
    await audit(c, req.user.id, suspended ? 'user.suspend' : 'user.unsuspend', req.params.id);
    return true;
  });
  if (!done) return res.status(404).json({ error: 'Utilisateur introuvable.' });
  res.json({ ok: true });
}));

export default r;
