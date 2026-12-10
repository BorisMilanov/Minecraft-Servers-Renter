import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/database.js';
import { plans } from '../src/plans.js';
import { addUsers, startGames } from './helpers.js';

test('the free plan is gone and each paid plan accepts only its number of servers', async () => {
  const db = openDatabase(':memory:');
  addUsers(db, 'a', 'b', 'c');
  const { server, base, create } = await startGames(db);

  try {
    assert.deepEqual(Object.keys(plans), ['paper3', 'paper6']);
    assert.deepEqual(plans.paper6, { ram: 6, players: 25, cents: 750, slots: 1 });

    // Retired plans cannot be bought any more.
    for (const retired of ['free', 'paper5', 'paper7']) {
      const response = await create('a', { slug: `old-${retired}`, plan: retired });
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /платен план/);
    }
    assert.equal((await create('a', { slug: 'no-plan' })).status, 400);

    const first = await create('a', { slug: 'world-one', plan: 'paper6' });
    assert.equal(first.status, 200);
    const body = await first.json();
    assert.equal(body.checkoutUrl, 'https://checkout.stripe.test/session');
    assert.equal(body.game.state, 'checkout');
    assert.equal(body.available.paper6, 0);

    const full = await create('b', { slug: 'world-two', plan: 'paper6' });
    assert.equal(full.status, 409);
    assert.match((await full.json()).error, /Няма свободни места/);

    const dashboard = await (await fetch(`${base}/servers`, { headers: { 'x-user': 'c' } })).json();
    assert.deepEqual(dashboard.available, { paper3: 3, paper6: 0 });
  } finally {
    server.close();
  }
});

test('free servers created before the plan was retired still show their plan', async () => {
  const db = openDatabase(':memory:');
  addUsers(db, 'old');
  db.prepare("INSERT INTO games (id, user_id, slug, port, state, plan, provider, payment_provider) VALUES ('g', 'old', 'legacy', 25567, 'started', 'free', 'mcsmanager', 'free')").run();
  const { server, base } = await startGames(db);
  try {
    const { game } = await (await fetch(`${base}/servers`, { headers: { 'x-user': 'old' } })).json();
    assert.equal(game.plan, 'free');
    assert.deepEqual(game.planInfo, { ram: 1.5, players: 8, cents: 0, slots: 0 });
  } finally {
    server.close();
  }
});
