
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import express from 'express';
import helmet from 'helmet';
import { openDatabase } from './database.js';
import { gameRoutes } from './games.js';
import { userAuth } from './auth.js';
 
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) loadEnvFile(envFile);
const env = process.env;
const dbPath = env.DB_PATH || fileURLToPath(new URL('../data/funmov.sqlite', import.meta.url));
const db = openDatabase(dbPath);
const app = express();
const auth = userAuth(db, env);
const games = gameRoutes(db, env);
app.disable('x-powered-by');
if (env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
const secure = env.SECURE_COOKIE !== 'false';
app.use(helmet({
  strictTransportSecurity: secure ? undefined : false,
  contentSecurityPolicy: { directives: { upgradeInsecureRequests: secure ? [] : null } },
}));
app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), games.billing.webhook);
function checkApiRequest(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(req.method) && req.get('X-FunMov-Request') !== '1') {
    return res.status(403).json({ error: 'Невалидна заявка.' });
  }
  next();
}
const parseApiBody = express.json({ limit: '8kb' });
app.use('/api', checkApiRequest, parseApiBody, auth.router);
app.use('/api', games.public);
app.use('/api', auth.requireUser, games);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Няма такъв API адрес.' }));
const frontend = fileURLToPath(new URL('../../client/dist/', import.meta.url));
app.use(express.static(frontend));
app.get(['/', '/login', '/register', '/account', '/admin', '/servers', '/servers/new'], (_req, res) => res.sendFile('index.html', { root: frontend }));
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = [400, 404, 413].includes(error.status) ? error.status : 500;
  if (status === 500) console.error('Request failed', error.name, error.code);
  res.status(status).json({ error: status === 404 ? 'Страницата липсва.' : 'Заявката не можа да се обработи.' });
});
const port = Number(env.PORT || 3000);
const host = env.HOST || '127.0.0.1';
// Express 5 calls this callback with the error when listening fails.
app.listen(port, host, (error) => {
  if (error) {
    console.error(`Could not listen on ${host}:${port}: ${error.code || error.message}`);
    process.exit(1);
  }
  console.log(`FunMov API listening on http://${host}:${port}`);
});
async function reconcileBilling() {
  try { await games.billing.reconcile(); }
  finally { setTimeout(reconcileBilling, 30000).unref(); }
}
void reconcileBilling();