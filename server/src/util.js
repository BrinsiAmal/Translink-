export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next); // erreurs async -> gestionnaire central
export const httpError = (status, message) => Object.assign(new Error(message), { status, safe: true }); // safe : message destiné à l'utilisateur
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s) => typeof s === 'string' && UUID_RE.test(s);
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^\+?[0-9 ]{8,15}$/;
export const TODAY_SQL = "(now() AT TIME ZONE 'Africa/Tunis')::date";
// Les routes avec :id rejettent tout ce qui n'est pas un UUID (évite une erreur SQL et des sondages)
export const uuidParam = (router) => router.param('id', (req, res, next, v) => (isUuid(v) ? next() : res.status(404).json({ error: 'Introuvable.' })));
export const audit = (client, actorId, action, target, meta = {}) =>
  client.query('INSERT INTO audit_log (actor_id, action, target, meta) VALUES ($1,$2,$3,$4)', [actorId, action, target, meta]);
