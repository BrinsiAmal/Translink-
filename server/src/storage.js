// Stockage des documents sensibles (privé). local = disque ; s3 = compatible S3 (AWS, Scaleway, MinIO…).
// Avec plusieurs instances de l'API, utilisez s3 : le disque local n'est pas partagé.
import fs from 'fs/promises';
import path from 'path';
import cfg from './config.js';

let impl;

async function localImpl() {
  const dir = path.resolve(cfg.UPLOAD_DIR);
  await fs.mkdir(dir, { recursive: true });
  const safe = (key) => { const p = path.join(dir, path.basename(key)); return p; }; // basename : pas de traversée de dossier
  return {
    put: (key, buf) => fs.writeFile(safe(key), buf, { mode: 0o600 }),
    get: (key) => fs.readFile(safe(key)),
    del: (key) => fs.rm(safe(key), { force: true }),
  };
}

async function s3Impl() {
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = await import('@aws-sdk/client-s3');
  const client = new S3Client({ region: cfg.S3.region, endpoint: cfg.S3.endpoint, forcePathStyle: cfg.S3.forcePathStyle });
  const Bucket = cfg.S3.bucket;
  return {
    put: (key, buf) => client.send(new PutObjectCommand({ Bucket, Key: key, Body: buf, ContentType: 'image/jpeg', ServerSideEncryption: 'AES256' })),
    get: async (key) => Buffer.from(await (await client.send(new GetObjectCommand({ Bucket, Key: key }))).Body.transformToByteArray()),
    del: (key) => client.send(new DeleteObjectCommand({ Bucket, Key: key })),
  };
}

export async function initStorage() { impl = cfg.STORAGE === 's3' ? await s3Impl() : await localImpl(); }
export const storage = {
  put: (k, b) => impl.put(k, b),
  get: (k) => impl.get(k),
  del: (k) => impl.del(k).catch(() => {}),
};
