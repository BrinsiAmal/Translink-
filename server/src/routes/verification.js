import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { randomUUID } from 'crypto';
import { query, tx } from '../db.js';
import { requireAuth } from '../auth.js';
import { storage } from '../storage.js';
import { uploadLimiter } from '../security.js';
import { ah, httpError, PHONE_RE } from '../util.js';

const r = Router();
const KINDS = ['cin', 'permis', 'photo'];
const LABEL = { cin: 'CIN', permis: 'permis de conduire', photo: 'photo personnelle' };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 3, fields: 10 },
  fileFilter: (_r, f, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(f.mimetype)),
});
const fields = upload.fields(KINDS.map((name) => ({ name, maxCount: 1 })));

// Seuls JPEG, PNG et WebP sont décodés : on vérifie les premiers octets AVANT sharp (qui sait lire SVG/HEIF/etc.
// d'après le contenu, quel que soit le type annoncé par le navigateur).
const isAllowedImage = (b) => b.length > 12 && (
  (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
  (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') ||
  (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'));

// Ré-encode chaque image : vérifie que c'est une vraie image, supprime les métadonnées (EXIF/GPS), limite la taille.
const clean = (buf) => sharp(buf, { limitInputPixels: 40_000_000 }).rotate()
  .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();

r.get('/transporteur/verification', requireAuth('transporteur'), ah(async (req, res) => {
  const v = (await query('SELECT * FROM verifications WHERE user_id = $1', [req.user.id])).rows[0];
  res.json({ status: v?.status || 'none', reason: v?.reason || '', companyName: v?.company_name || '', carSerial: v?.car_serial || '', phone: v?.phone || req.user.phone });
}));

r.post('/transporteur/verification', uploadLimiter, requireAuth('transporteur'),
  (req, res, next) => fields(req, res, (err) => (err
    ? res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Fichier trop lourd (5 Mo max).' : 'Envoi invalide.' })
    : next())),
  ah(async (req, res) => {
    const { companyName = '', carSerial = '', phone = '' } = req.body || {};
    if (companyName.trim().length < 2 || companyName.length > 100) throw httpError(400, 'Nom de société requis (ou votre nom si vous êtes particulier).');
    if (!/^[A-Za-z0-9 \-]{5,30}$/.test(carSerial.trim())) throw httpError(400, 'Numéro de série / immatriculation du véhicule invalide.');
    if (!PHONE_RE.test(phone.trim())) throw httpError(400, 'Numéro de téléphone invalide.');

    const cur = (await query('SELECT * FROM verifications WHERE user_id = $1', [req.user.id])).rows[0];
    if (cur && cur.status !== 'rejected') throw httpError(409, 'Une demande est déjà en cours ou validée.');

    const keys = {};
    try {
      for (const k of KINDS) {
        const f = req.files?.[k]?.[0];
        if (!f) throw httpError(400, `Photo manquante : ${LABEL[k]} (JPG, PNG ou WebP).`);
        let out;
        try { if (!isAllowedImage(f.buffer)) throw new Error('format'); out = await clean(f.buffer); } catch { throw httpError(400, `Image invalide : ${LABEL[k]}.`); }
        keys[k] = `verif/${randomUUID()}.jpg`;
        await storage.put(keys[k], out);
      }
      const ok = await tx(async (c) => {
        const ins = await c.query(
          `INSERT INTO verifications (user_id, status, company_name, car_serial, phone, file_cin, file_permis, file_photo)
           VALUES ($1,'pending',$2,$3,$4,$5,$6,$7)
           ON CONFLICT (user_id) DO UPDATE SET status='pending', company_name=EXCLUDED.company_name, car_serial=EXCLUDED.car_serial,
             phone=EXCLUDED.phone, file_cin=EXCLUDED.file_cin, file_permis=EXCLUDED.file_permis, file_photo=EXCLUDED.file_photo,
             reason='', submitted_at=now(), reviewed_at=NULL
           WHERE verifications.status = 'rejected' RETURNING user_id`,
          [req.user.id, companyName.trim(), carSerial.trim().toUpperCase(), phone.trim(), keys.cin, keys.permis, keys.photo]);
        if (!ins.rowCount) return false; // une demande concurrente existe déjà
        await c.query('UPDATE users SET company = $2, phone = $3 WHERE id = $1', [req.user.id, companyName.trim(), phone.trim()]);
        return true;
      });
      if (!ok) throw httpError(409, 'Une demande est déjà en cours ou validée.');
    } catch (e) {
      await Promise.all(Object.values(keys).map((k) => storage.del(k))); // pas de fichiers orphelins
      throw e;
    }
    if (cur) await Promise.all([cur.file_cin, cur.file_permis, cur.file_photo].map((k) => storage.del(k))); // anciens documents refusés
    res.status(201).json({ status: 'pending' });
  }));

export default r;
