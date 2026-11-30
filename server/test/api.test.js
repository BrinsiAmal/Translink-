// Tests d'intégration : nécessitent un PostgreSQL (DATABASE_URL), ex. celui du docker-compose ou du CI.
process.env.DATABASE_URL ||= 'postgres://postgres:postgres@localhost:5432/translink_test';
process.env.LOG_LEVEL = 'silent';
process.env.NODE_ENV = 'test';
process.env.UPLOAD_DIR = '/tmp/translink-test-uploads';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';

const { migrate, pool, query } = await import('../src/db.js');
const { initStorage } = await import('../src/storage.js');
const { createApp } = await import('../src/app.js');

let app, png;
const PW = 'motdepasse-solide-1';
const agent = () => request.agent(app);
const future = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const reg = (a, role, email, extra = {}) => a.post('/api/auth/register').send({ role, name: email.split('@')[0], email, phone: '+21620123456', password: PW, ...extra });
const offerBody = (o = {}) => ({
  direction: 'tn_to_abroad', currency: 'TND', pricePerKg: 8, minWeight: 5, departureDate: future(10), goods: ['Colis'],
  steps: [{ kind: 'tn', governorate: 'tunis', role: 'depart' }, { kind: 'abroad', country: 'FR', role: 'arrivee' }], ...o,
});

before(async () => {
  await migrate();
  await initStorage();
  await query('TRUNCATE users, audit_log CASCADE');
  await query(`INSERT INTO users (role, name, email, password_hash) VALUES ('admin','Admin','admin@t.tn',$1)`, [await bcrypt.hash('Admin-Test-12345', 4)]);
  app = createApp();
  png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#336699' } }).png().toBuffer();
});
after(() => pool.end());

test('santé et en-têtes de sécurité', async () => {
  assert.equal((await request(app).get('/healthz')).status, 200);
  assert.equal((await request(app).get('/readyz')).status, 200);
  const r = await request(app).get('/api/geo');
  assert.match(r.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(r.headers['x-powered-by'], undefined);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
});

test('inscription : validation, doublon (insensible à la casse), cookie httpOnly', async () => {
  const a = agent();
  assert.equal((await reg(a, 'client', 'sam@t.tn', { password: 'court' })).status, 400);
  assert.equal((await reg(a, 'admin', 'x@t.tn')).status, 400); // pas d'auto-inscription admin
  const ok = await reg(a, 'client', 'sam@t.tn');
  assert.equal(ok.status, 201);
  assert.match(ok.headers['set-cookie'][0], /HttpOnly/);
  assert.equal(ok.body.user.passwordHash, undefined);
  assert.equal((await reg(agent(), 'transporteur', 'SAM@t.tn')).status, 409);
});

test('CSRF : une requête venant d’un autre site est refusée', async () => {
  const r = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: 'a@b.c', password: 'x' });
  assert.equal(r.status, 403);
});

test('CSRF : localhost accepté hors production', async () => {
  const dev = await request(app).post('/api/auth/login').set('Origin', 'http://localhost:5173').send({ email: 'a@b.c', password: 'x' });
  assert.equal(dev.status, 401); // passe le contrôle d'origine, échoue seulement sur les identifiants
});

test('erreurs : aucun détail interne exposé', async () => {
  const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{oops');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, 'Requête invalide.');
  const big = await request(app).post('/api/auth/login').send({ email: 'x'.repeat(30000), password: 'y' });
  assert.equal(big.status, 413);
  assert.equal((await request(app).get('/api/introuvable')).status, 404);
});

test('connexion : verrouillage après 5 échecs, message identique', async () => {
  await reg(agent(), 'client', 'lock@t.tn');
  let last;
  for (let i = 0; i < 6; i++) last = await request(app).post('/api/auth/login').send({ email: 'lock@t.tn', password: 'faux-mot-de-passe' });
  assert.equal(last.status, 401);
  const good = await request(app).post('/api/auth/login').send({ email: 'lock@t.tn', password: PW });
  assert.equal(good.status, 401); // verrouillé même avec le bon mot de passe
  const unknown = await request(app).post('/api/auth/login').send({ email: 'inconnu@t.tn', password: 'faux-mot-de-passe' });
  assert.equal(unknown.body.error, good.body.error);
});

test('rôles et révocation de session', async () => {
  const c = agent(), t = agent();
  await reg(c, 'client', 'c1@t.tn'); await reg(t, 'transporteur', 't1@t.tn');
  assert.equal((await c.get('/api/transporteur/dashboard')).status, 403);
  assert.equal((await t.post('/api/offers').send({})).status, 400);
  assert.equal((await c.post('/api/offers').send(offerBody())).status, 403);
  assert.equal((await request(app).get('/api/auth/me')).status, 401);
  assert.equal((await c.get('/api/auth/me')).status, 200);
  const stale = agent(); await stale.post('/api/auth/login').send({ email: 'c1@t.tn', password: PW });
  await c.post('/api/auth/logout-all');
  assert.equal((await stale.get('/api/auth/me')).status, 401); // l'autre appareil est déconnecté
});

test('offres : validation, cycle de vie, liste publique sans données privées', async () => {
  const t = agent(), c = agent(), other = agent();
  await reg(t, 'transporteur', 'to@t.tn'); await reg(c, 'client', 'co@t.tn'); await reg(other, 'transporteur', 'ot@t.tn');
  const bad = [
    offerBody({ direction: 'abroad_to_tn' }), offerBody({ pricePerKg: -1 }), offerBody({ departureDate: future(-2) }),
    offerBody({ currency: 'USD' }), offerBody({ capacityKg: 2 }),
    offerBody({ steps: [{ kind: 'tn', governorate: 'tunis', role: 'depart' }, { kind: 'abroad', country: 'ZZ', role: 'arrivee' }] }),
  ];
  for (const b of bad) assert.equal((await t.post('/api/offers').send(b)).status, 400);
  const created = await t.post('/api/offers').send(offerBody());
  assert.equal(created.status, 201);
  const id = created.body.offer.id;
  const list = await request(app).get('/api/offers');
  assert.equal(list.body.offers.length >= 1, true);
  assert.doesNotMatch(JSON.stringify(list.body), /email|phone|password/i);
  assert.equal((await other.post(`/api/offers/${id}/status`).send({ action: 'disable' })).status, 404);
  assert.equal((await request(app).get('/api/offers/pas-un-uuid')).status, 404);
  assert.equal((await t.post(`/api/offers/${id}/status`).send({ action: 'disable' })).status, 200);
  assert.equal((await c.get(`/api/offers/${id}`)).status, 404); // invisible pour les clients
  assert.equal((await t.get(`/api/offers/${id}`)).status, 200); // visible du propriétaire
  await t.post(`/api/offers/${id}/status`).send({ action: 'enable' });
  assert.equal((await t.post(`/api/offers/${id}/done`)).status, 200);
  assert.equal((await t.post(`/api/offers/${id}/status`).send({ action: 'enable' })).status, 400);
  assert.equal((await t.get('/api/transporteur/dashboard')).body.stats.objectifsAtteints, 1);
  assert.equal((await t.delete(`/api/offers/${id}`)).status, 200);
});

test('offre expirée : masquée automatiquement', async () => {
  const t = agent(); await reg(t, 'transporteur', 'exp@t.tn');
  const id = (await t.post('/api/offers').send(offerBody())).body.offer.id;
  await query("UPDATE offers SET departure_date = current_date - 5 WHERE id = $1", [id]);
  assert.equal((await request(app).get(`/api/offers/${id}`)).status, 404);
  assert.equal((await t.get('/api/my/offers')).body.offers.find((o) => o.id === id).status, 'expired');
});

test('chat : seul le client ouvre, accès réservé aux participants, non lus', async () => {
  const t = agent(), c = agent(), x = agent();
  const tid = (await reg(t, 'transporteur', 'ct@t.tn')).body.user.id;
  await reg(c, 'client', 'cc@t.tn'); await reg(x, 'client', 'cx@t.tn');
  assert.equal((await t.post('/api/conversations').send({ transporteurId: tid })).status, 403);
  const cid = (await c.post('/api/conversations').send({ transporteurId: tid })).body.conversation.id;
  assert.equal((await c.post('/api/conversations').send({ transporteurId: tid })).body.conversation.id, cid); // pas de doublon
  assert.equal((await x.get(`/api/conversations/${cid}/messages`)).status, 404); // tiers exclu
  assert.equal((await x.post(`/api/conversations/${cid}/messages`).send({ text: 'intrus' })).status, 404);
  assert.equal((await c.post(`/api/conversations/${cid}/messages`).send({ text: 'x'.repeat(1001) })).status, 400);
  await c.post(`/api/conversations/${cid}/messages`).send({ text: '<b>Bonjour</b>' });
  assert.equal((await t.get('/api/unread-count')).body.count, 1);
  const msgs = (await t.get(`/api/conversations/${cid}/messages`)).body;
  assert.equal(msgs.messages[0].text, '<b>Bonjour</b>'); // stocké tel quel ; React l'échappe à l'affichage
  assert.equal((await t.get('/api/unread-count')).body.count, 0);
});

test('vérification : fichiers contrôlés, accès admin tracé, approbation, badge', async () => {
  const t = agent(), c = agent(), adm = agent();
  const uid = (await reg(t, 'transporteur', 'vt@t.tn')).body.user.id;
  await reg(c, 'client', 'vc@t.tn');
  const send = (a, files) => {
    let q = a.post('/api/transporteur/verification').field('companyName', 'Ali Transport').field('carSerial', '123 TUN 4567').field('phone', '+21620123456');
    for (const [k, v] of Object.entries(files)) q = q.attach(k, v, { filename: `${k}.png`, contentType: 'image/png' });
    return q;
  };
  const fake = Buffer.from('ceci n’est pas une image');
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
  assert.equal((await send(t, { cin: png, permis: png })).status, 400);            // fichier manquant
  assert.equal((await send(t, { cin: fake, permis: png, photo: png })).status, 400); // faux fichier refusé
  assert.equal((await send(t, { cin: svg, permis: png, photo: png })).status, 400);  // SVG déguisé en PNG refusé
  assert.equal((await send(c, { cin: png, permis: png, photo: png })).status, 403); // un client ne peut pas
  assert.equal((await send(t, { cin: png, permis: png, photo: png })).status, 201);
  assert.equal((await send(t, { cin: png, permis: png, photo: png })).status, 409); // déjà en cours

  assert.equal((await adm.post('/api/auth/login').send({ email: 'admin@t.tn', password: 'Admin-Test-12345' })).status, 200);
  assert.equal((await t.get('/api/admin/verifications')).status, 403);
  const list = await adm.get('/api/admin/verifications');
  assert.ok(list.body.items.some((i) => i.id === uid));
  const img = await adm.get(`/api/admin/verifications/${uid}/files/cin`);
  assert.equal(img.headers['content-type'], 'image/jpeg');
  assert.equal((await t.get(`/api/admin/verifications/${uid}/files/cin`)).status, 403);
  assert.equal((await adm.post(`/api/admin/verifications/${uid}`).send({ decision: 'reject' })).status, 400); // motif obligatoire
  assert.equal((await adm.post(`/api/admin/verifications/${uid}`).send({ decision: 'approve' })).status, 200);
  assert.equal((await t.get('/api/auth/me')).body.user.verified, true);
  assert.equal((await request(app).get('/api/transporteurs')).body.transporteurs.find((x) => x.id === uid).verified, true);
  const log = await query("SELECT action FROM audit_log WHERE target = $1 ORDER BY id", [uid]);
  assert.deepEqual(log.rows.map((r) => r.action), ['document.view', 'verification.approve']);
});

test('modération : un compte suspendu perd sa session et disparaît des listes', async () => {
  const t = agent(), adm = agent();
  const uid = (await reg(t, 'transporteur', 'sus@t.tn')).body.user.id;
  await adm.post('/api/auth/login').send({ email: 'admin@t.tn', password: 'Admin-Test-12345' });
  assert.equal((await adm.post(`/api/admin/users/${uid}/suspend`).send({ suspended: true })).status, 200);
  assert.equal((await t.get('/api/auth/me')).status, 401);
  assert.equal((await request(app).get('/api/transporteurs')).body.transporteurs.some((x) => x.id === uid), false);
  assert.equal((await agent().post('/api/auth/login').send({ email: 'sus@t.tn', password: PW })).status, 401);
});
