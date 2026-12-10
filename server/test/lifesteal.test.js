import assert from 'node:assert/strict';
import test from 'node:test';
import { createMcsManager } from '../src/mcsmanager.js';
import { openDatabase } from '../src/database.js';
import { kindEnv } from '../src/serverKinds.js';
import { addUsers, startGames } from './helpers.js';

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
  addUsers(db, 'a');
  const { server, base, create } = await startGames(db, { GAME_HOST: '192.168.0.156' });

  try {
    assert.equal((await create('a', { slug: 'bad-kind', plan: 'paper3', kind: 'skyblock' })).status, 400);
    const created = await (await create('a', { slug: 'hearts', plan: 'paper3', kind: 'lifesteal' })).json();
    assert.equal(created.game.kind, 'lifesteal');
    assert.equal(created.games[0].kind, 'lifesteal');

    // Only running servers are public (this one still waits for payment).
    assert.deepEqual((await (await fetch(`${base}/public/servers`)).json()).servers, []);
    db.prepare("UPDATE games SET state = 'started'").run();
    // MCSManager is unreachable here, so the player count is unknown.
    const [listed] = (await (await fetch(`${base}/public/servers`)).json()).servers;
    assert.deepEqual(listed, {
      slug: 'hearts', kind: 'lifesteal', plan: 'paper3', address: '192.168.0.156:25567', ram: 3,
      online: null, players: null, maxPlayers: 10,
    });
  } finally {
    server.close();
  }
});
