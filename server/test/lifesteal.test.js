import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createMcsManager } from '../src/mcsmanager.js';
import { openDatabase } from '../src/database.js';
import { gameRoutes } from '../src/games.js';
import { kindEnv } from '../src/serverKinds.js';

// Minimal MCSManager: one instance whose status goes 0 stopped -> 3 running -> 1 stopping -> 0.
function fakeMcsManager() {
  const state = { config: null, status: 0, deleted: false, stops: 0, info: { mcPingOnline: true, currentPlayers: 4, maxPlayers: 10 } };
  const request = async (url, options) => {
    let data;
    if (url.pathname.endsWith('remote_service_instances')) {
      data = { data: state.config && !state.deleted ? [{ instanceUuid: 'uuid', config: state.config }] : [] };
    } else if (url.pathname === '/api/instance' && options.method === 'POST') {
      state.config = JSON.parse(options.body);
      data = { instanceUuid: 'uuid' };
    } else if (url.pathname === '/api/instance' && options.method === 'DELETE') {
      assert.equal(state.status, 0, 'deleted only after it stopped');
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

const env = { MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon' };

test('Lifesteal servers get the plugin list and Survival servers get none', async () => {
  assert.deepEqual(kindEnv('survival'), []);
  assert.deepEqual(kindEnv('lifesteal'), ['MODRINTH_PROJECTS=lifestealz?,luckperms?,chunky?,essentialsx?']);

  const { state, request } = fakeMcsManager();
  const manager = createMcsManager(env, request, 1);
  await manager.start({ id: 'id', slug: 'pvp', port: 25567, plan: 'paper3', kind: 'lifesteal' }, '26.3');
  assert.ok(state.config.docker.env.includes('MODRINTH_PROJECTS=lifestealz?,luckperms?,chunky?,essentialsx?'));
  assert.ok(state.config.docker.env.includes('TYPE=PAPER'));
});

test('reports players and deletes a running server in one call', async () => {
  const { state, request } = fakeMcsManager();
  const manager = createMcsManager(env, request, 1);
  const game = { id: 'id', slug: 'pvp', port: 25567, plan: 'free' };
  await manager.start(game, '26.3');

  assert.deepEqual(await manager.status(game), { online: true, players: 4, maxPlayers: 10 });
  await manager.remove(game);
  assert.equal(state.stops, 1);
  assert.equal(state.deleted, true);
});

test('lists running servers publicly and stores the chosen server type', async () => {
  const db = openDatabase(':memory:');
  db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run('a', 'a@example.com', 'hash');
  const routes = gameRoutes(db, {
    MINECRAFT_ENABLED: 'true', MINECRAFT_PROVIDER: 'mcsmanager', GAME_HOST: '192.168.0.156',
    MCSM_URL: 'http://127.0.0.1:9', MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon',
  });
  const app = express();
  app.use(express.json());
  app.use('/api', routes.public);
  app.use((req, _res, next) => { req.account = { id: 'a' }; next(); });
  app.use('/api', routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const create = (body) => fetch(`${base}/servers`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ acceptEula: true, plan: 'free', ...body }),
  });

  try {
    assert.equal((await create({ slug: 'bad-kind', kind: 'skyblock' })).status, 400);
    const created = await (await create({ slug: 'hearts', kind: 'lifesteal' })).json();
    assert.equal(created.game.kind, 'lifesteal');
    assert.equal(created.games[0].kind, 'lifesteal');

    // Only running servers are public; MCSManager is unreachable here, so players are unknown.
    assert.deepEqual((await (await fetch(`${base}/public/servers`)).json()).servers, []);
    // Let the background start-up (which fails against the closed port) finish first.
    while (db.prepare('SELECT state FROM games').get().state === 'provisioning') await new Promise((resolve) => setTimeout(resolve, 5));
    db.prepare("UPDATE games SET state = 'started'").run();
    const [listed] = (await (await fetch(`${base}/public/servers`)).json()).servers;
    assert.deepEqual(listed, {
      slug: 'hearts', kind: 'lifesteal', plan: 'free', address: '192.168.0.156:25567', ram: 1.5,
      online: null, players: null, maxPlayers: 8,
    });
  } finally {
    server.close();
  }
});
