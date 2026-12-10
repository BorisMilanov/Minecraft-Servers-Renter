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

/** Minimal MCSManager: one instance whose status goes 0 stopped -> 3 running -> 1 stopping -> 0. */
export function fakeMcsManager() {
  const state = { config: null, status: 0, deleted: false, stops: 0, updates: 0, info: { mcPingOnline: true, currentPlayers: 4, maxPlayers: 10 } };
  const request = async (url, options) => {
    let data;
    if (url.pathname.endsWith('remote_service_instances')) {
      data = { data: state.config && !state.deleted ? [{ instanceUuid: 'uuid', config: state.config }] : [] };
    } else if (url.pathname === '/api/instance' && options.method === 'POST') {
      state.config = JSON.parse(options.body);
      data = { instanceUuid: 'uuid' };
    } else if (url.pathname === '/api/instance' && options.method === 'PUT') {
      state.config = JSON.parse(options.body);
      state.updates++;
      data = {};
    } else if (url.pathname === '/api/instance' && options.method === 'DELETE') {
      if (state.status !== 0) throw new Error('Deleted before it stopped');
      state.deleted = true;
      data = {};
    } else if (url.pathname.endsWith('/open')) {
      state.status = 3;
      data = {};
    } else if (url.pathname.endsWith('/stop')) {
      state.stops++;
      state.status = 1;
      data = {};
    } else {
      data = { status: state.status, config: state.config, info: state.info };
      if (state.status === 1) state.status = 0; // Stopped by the next poll.
    }
    return Response.json({ status: 200, data });
  };
  return { state, request };
}

export function addUsers(db, ...ids) {
  for (const id of ids) db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(id, `${id}@example.com`, 'hash');
}
