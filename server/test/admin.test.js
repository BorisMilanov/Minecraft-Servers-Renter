import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { openDatabase } from '../src/database.js';
import { userAuth } from '../src/auth.js';
import { gameRoutes } from '../src/games.js';
import { gamePlan } from '../src/plans.js';
import { createMcsManager } from '../src/mcsmanager.js';
import { fakeMcsManager } from './helpers.js';

// A test password, not the real one: the real one lives only in the server's settings.
const env = {
  ADMIN_USERNAME: 'borissandev', ADMIN_PASSWORD: 'test-admin-pass1', SECURE_COOKIE: 'false',
  MINECRAFT_ENABLED: 'true', MINECRAFT_PROVIDER: 'mcsmanager',
  MCSM_URL: 'http://127.0.0.1:9', MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon',
};

async function start(db, settings = env) {
  const auth = userAuth(db, settings);
  await auth.ready;
  const app = express();
  app.use(express.json());
  app.use('/api', auth.router);
  app.use('/api', auth.requireUser, gameRoutes(db, settings));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = (path, { cookie, body } = {}) => fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  const login = async (path, username, password) => {
    const response = await call(path, { body: { username, password } });
    return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  return { server, call, login };
}

test('admin logs in as borissandev and creates servers with any RAM and type', async () => {
  const db = openDatabase(':memory:');
  const { server, call, login } = await start(db);
  try {
    // Nobody else can register the admin's name, in any letter case.
    assert.equal((await login('/register', 'borissandev', 'whatever1')).status, 409);
    assert.equal((await login('/register', 'BorisSandev', 'whatever1')).status, 409);
    const admin = await login('/login', 'borissandev', 'test-admin-pass1');
    assert.equal(admin.status, 200);
    const player = await login('/register', 'steve', 'secret1');

    assert.equal((await (await call('/me', { cookie: admin.cookie })).json()).admin, true);
    assert.equal((await (await call('/me', { cookie: player.cookie })).json()).admin, false);

    // Players cannot use the admin panel.
    assert.equal((await call('/admin/servers', { cookie: player.cookie })).status, 403);
    assert.equal((await call('/admin/servers', { cookie: player.cookie, body: { slug: 'nope', ram: 4, acceptEula: true } })).status, 403);

    const base = { acceptEula: true, kind: 'lifesteal' };
    for (const bad of [{ ram: 0.5 }, { ram: 29 }, { ram: 2.3 }, { ram: 'lots' }, { ram: 4, players: 0 }, { ram: 4, kind: 'skyblock' }]) {
      assert.equal((await call('/admin/servers', { cookie: admin.cookie, body: { ...base, slug: 'bad-one', ...bad } })).status, 400, JSON.stringify(bad));
    }

    const created = await call('/admin/servers', { cookie: admin.cookie, body: { ...base, slug: 'hearts', ram: 12.5, players: 40 } });
    assert.equal(created.status, 202);
    const overview = await created.json();
    const [hearts] = overview.servers;
    assert.deepEqual(
      { slug: hearts.slug, owner: hearts.owner, mine: hearts.mine, plan: hearts.plan, kind: hearts.kind, ram: hearts.ram, players: hearts.players, cents: hearts.cents },
      { slug: 'hearts', owner: 'borissandev', mine: true, plan: 'custom', kind: 'lifesteal', ram: 12.5, players: 40, cents: 0 },
    );
    assert.equal(overview.ramUsed, 12.5);

    // Admin servers are free and take none of the public places.
    const dashboard = await (await call('/servers', { cookie: admin.cookie })).json();
    assert.deepEqual(dashboard.available, { free: 3, paper3: 3, paper6: 1 });
    assert.equal(dashboard.game.planInfo.ram, 12.5);

    // The player sees every server in the overview only as admin, not their own list.
    assert.deepEqual((await (await call('/servers', { cookie: player.cookie })).json()).games, []);
  } finally {
    server.close();
  }
});

test('changing ADMIN_PASSWORD resets the admin password on the next start', async () => {
  const db = openDatabase(':memory:');
  const first = await start(db);
  first.server.close();
  const second = await start(db, { ...env, ADMIN_PASSWORD: 'new-admin-pass2' });
  try {
    assert.equal((await second.login('/login', 'borissandev', 'test-admin-pass1')).status, 401);
    assert.equal((await second.login('/login', 'borissandev', 'new-admin-pass2')).status, 200);
  } finally {
    second.server.close();
  }
});

test('an admin server gets exactly its RAM, players and plugins', async () => {
  const { state, request } = fakeMcsManager();
  const game = { id: 'id', slug: 'big', port: 25567, plan: 'custom', kind: 'lifesteal', ram: 12.5, players: 40 };
  assert.deepEqual(gamePlan(game), { ram: 12.5, players: 40, cents: 0, slots: 0 });
  await createMcsManager({ MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon' }, request, 1).start(game, '26.3');
  assert.equal(state.config.docker.memory, 12800);
  assert.ok(state.config.docker.env.includes('MAX_MEMORY=12288M'));
  assert.ok(state.config.docker.env.includes('MAX_PLAYERS=40'));
  assert.ok(state.config.docker.env.some((entry) => entry.startsWith('MODRINTH_PROJECTS=lifestealz')));
});
