import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { openDatabase } from '../src/database.js';
import { gameRoutes } from '../src/games.js';
import { plans } from '../src/plans.js';

test('each plan accepts only its number of servers', async () => {
  const db = openDatabase(':memory:');
  for (const id of ['a', 'b', 'c']) {
    db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(id, `${id}@example.com`, 'hash');
  }
  // MCSManager at a closed local port: provisioning fails fast without touching Docker.
  const routes = gameRoutes(db, {
    MINECRAFT_ENABLED: 'true', MINECRAFT_PROVIDER: 'mcsmanager',
    MCSM_URL: 'http://127.0.0.1:9', MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon',
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.account = { id: req.get('x-user') }; next(); });
  app.use('/api', routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const create = (user, slug) => fetch(`${base}/servers`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user': user },
    body: JSON.stringify({ slug, acceptEula: true, plan: 'free' }),
  });

  try {
    assert.equal(plans.free.slots, 2);
    const first = await create('a', 'world-one');
    assert.equal(first.status, 202);
    assert.equal((await first.json()).available.free, 1);
    assert.equal((await create('b', 'world-two')).status, 202);

    const full = await create('c', 'world-three');
    assert.equal(full.status, 409);
    assert.match((await full.json()).error, /Няма свободни места/);

    const dashboard = await (await fetch(`${base}/servers`, { headers: { 'x-user': 'c' } })).json();
    assert.deepEqual(dashboard.available, { free: 0, paper3: 3, paper5: 1, paper7: 1 });
  } finally {
    server.close();
  }
});
