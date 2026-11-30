import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';
import { msgLimiter } from '../security.js';
import { ah, isUuid, uuidParam } from '../util.js';

const r = Router();
uuidParam(r);
const both = requireAuth(['client', 'transporteur']);
const party = (o) => (o ? { id: o.id, name: o.name, company: o.company, role: o.role, verified: o.verified } : null);

const getConvo = async (id, uid) =>
  (await query('SELECT * FROM conversations WHERE id = $1 AND (client_id = $2 OR transporteur_id = $2)', [id, uid])).rows[0];

r.get('/unread-count', both, ah(async (req, res) => {
  const { rows } = await query(
    `SELECT count(*)::int AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE (c.client_id = $1 OR c.transporteur_id = $1) AND m.sender_id <> $1 AND m.read_at IS NULL`, [req.user.id]);
  res.json({ count: rows[0].n });
}));

r.post('/conversations', requireAuth('client'), ah(async (req, res) => { // seul le client ouvre la conversation
  const tid = req.body?.transporteurId;
  if (!isUuid(tid)) return res.status(404).json({ error: 'Transporteur introuvable.' });
  const t = (await query("SELECT id FROM users WHERE id = $1 AND role = 'transporteur' AND NOT suspended", [tid])).rows[0];
  if (!t) return res.status(404).json({ error: 'Transporteur introuvable.' });
  const { rows } = await query(
    `INSERT INTO conversations (client_id, transporteur_id) VALUES ($1,$2)
     ON CONFLICT (client_id, transporteur_id) DO UPDATE SET client_id = EXCLUDED.client_id RETURNING id`, [req.user.id, tid]);
  res.status(201).json({ conversation: { id: rows[0].id } });
}));

r.get('/conversations', both, ah(async (req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.last_message_at, o.id AS oid, o.name, o.company, o.role, o.verified,
       (SELECT text FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last,
       (SELECT count(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
     FROM conversations c
     JOIN users o ON o.id = CASE WHEN c.client_id = $1 THEN c.transporteur_id ELSE c.client_id END
     WHERE c.client_id = $1 OR c.transporteur_id = $1
     ORDER BY c.last_message_at DESC LIMIT 100`, [req.user.id]);
  res.json({ conversations: rows.map((x) => ({
    id: x.id, lastMessageAt: x.last_message_at, last: x.last || '', unread: x.unread,
    other: party({ id: x.oid, name: x.name, company: x.company, role: x.role, verified: x.verified }),
  })) });
}));

r.get('/conversations/:id/messages', both, ah(async (req, res) => {
  const c = await getConvo(req.params.id, req.user.id);
  if (!c) return res.status(404).json({ error: 'Conversation introuvable.' });
  await query('UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL', [c.id, req.user.id]);
  const otherId = c.client_id === req.user.id ? c.transporteur_id : c.client_id;
  const [other, msgs] = await Promise.all([
    query('SELECT id, name, company, role, verified FROM users WHERE id = $1', [otherId]),
    query(`SELECT * FROM (SELECT id, sender_id, text, created_at FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 200) s ORDER BY created_at`, [c.id]),
  ]);
  res.json({
    other: party(other.rows[0]), me: req.user.id,
    messages: msgs.rows.map((m) => ({ id: m.id, senderId: m.sender_id, text: m.text, createdAt: m.created_at })),
  });
}));

r.post('/conversations/:id/messages', msgLimiter, both, ah(async (req, res) => {
  const c = await getConvo(req.params.id, req.user.id);
  if (!c) return res.status(404).json({ error: 'Conversation introuvable.' });
  const text = String(req.body?.text ?? '').trim();
  if (!text || text.length > 1000) return res.status(400).json({ error: 'Message vide ou trop long (1000 caractères max).' });
  const { rows } = await query(
    `WITH m AS (INSERT INTO messages (conversation_id, sender_id, text) VALUES ($1,$2,$3) RETURNING id, sender_id, text, created_at),
          u AS (UPDATE conversations SET last_message_at = now() WHERE id = $1)
     SELECT * FROM m`, [c.id, req.user.id, text]);
  const m = rows[0];
  res.status(201).json({ message: { id: m.id, senderId: m.sender_id, text: m.text, createdAt: m.created_at } });
}));

export default r;
