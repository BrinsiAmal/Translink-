import pino from 'pino';
import cfg from './config.js';

// Logs JSON structurés ; cookies et en-têtes sensibles masqués.
export default pino({
  level: cfg.LOG_LEVEL,
  redact: { paths: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'], censor: '[masqué]' },
});
