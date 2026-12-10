import express from 'express';
import { gameRoutes } from '../src/games.js';

/**
 * Game routes on a random local port, with fake login (x-user header) and a fake
 * Stripe Checkout. MCSManager points at a closed port, so nothing is started.
 */
export async function startGames(db, env = {}) {
  const stripe = { checkout: { sessions: {
    create: async () => ({ id: `cs_${Math.random()}`, status: 'open', url: 'https://checkout.stripe.test/session' }),
  } } };
  const routes = gameRoutes(db, {
    MINECRAFT_ENABLED: 'true', MINECRAFT_PROVIDER: 'mcsmanager',
    MCSM_URL: 'http://127.0.0.1:9', MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon',
    STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_WEBHOOK_SECRET: 'whsec_fake', PUBLIC_URL: 'http://192.168.0.156:8081',
    ...env,
  }, { stripe });
  const app = express();
  app.use(express.json());
  app.use('/api', routes.public);
  app.use((req, _res, next) => { req.account = { id: req.get('x-user') }; next(); });
  app.use('/api', routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const create = (user, body) => fetch(`${base}/servers`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user': user },
    body: JSON.stringify({ acceptEula: true, ...body }),
  });
  return { server, base, create };
}

export function addUsers(db, ...ids) {
  for (const id of ids) db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(id, `${id}@example.com`, 'hash');
}
