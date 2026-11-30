// Configuration centralisée + validation au démarrage (échec rapide si mal configuré).
const env = process.env;
const PROD = env.NODE_ENV === 'production';
const problems = [];

const cfg = {
  PROD,
  PORT: Number(env.PORT) || 4000,
  DATABASE_URL: env.DATABASE_URL || (PROD ? '' : 'postgres://postgres:postgres@localhost:5432/translink'),
  DB_POOL_MAX: Number(env.DB_POOL_MAX) || 10,
  JWT_SECRET: env.JWT_SECRET || (PROD ? '' : 'dev-secret-uniquement-pour-le-developpement-0123456789'),
  APP_ORIGINS: (env.APP_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean), // ex. https://translink.tn
  TRUST_PROXY: env.TRUST_PROXY || (PROD ? '1' : 'false'), // nb de proxys devant l'API
  LOG_LEVEL: env.LOG_LEVEL || (PROD ? 'info' : 'debug'),
  ADMIN_EMAIL: (env.ADMIN_EMAIL || (PROD ? '' : 'admin@translink.local')).toLowerCase(),
  ADMIN_PASSWORD: env.ADMIN_PASSWORD || (PROD ? '' : 'Admin-Dev-12345!'),
  STORAGE: env.STORAGE || 'local', // local | s3
  UPLOAD_DIR: env.UPLOAD_DIR || 'uploads',
  S3: { bucket: env.S3_BUCKET, region: env.S3_REGION || 'eu-west-3', endpoint: env.S3_ENDPOINT, forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true' },
};

if (!cfg.DATABASE_URL) problems.push('DATABASE_URL requis');
if (PROD && cfg.JWT_SECRET.length < 32) problems.push('JWT_SECRET requis (32 caractères minimum)');
if (cfg.ADMIN_PASSWORD && PROD && cfg.ADMIN_PASSWORD.length < 12) problems.push('ADMIN_PASSWORD : 12 caractères minimum');
if (!['local', 's3'].includes(cfg.STORAGE)) problems.push('STORAGE doit valoir local ou s3');
if (cfg.STORAGE === 's3' && !cfg.S3.bucket) problems.push('S3_BUCKET requis avec STORAGE=s3');
if (PROD && cfg.STORAGE === 'local') console.warn('[config] STORAGE=local : non adapté à plusieurs instances. Utilisez s3.');
if (problems.length) { console.error('Configuration invalide :\n - ' + problems.join('\n - ')); process.exit(1); }

export default cfg;
