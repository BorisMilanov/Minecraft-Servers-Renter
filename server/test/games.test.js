import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/database.js';
import { plans } from '../src/plans.js';
import { addUsers, startGames } from './helpers.js';

test('Brick is free with 3 places, retired plans are rejected, and each plan accepts only its number of servers', async () => {
  const db = openDatabase(':memory:');
  addUsers(db, 'a', 'b', 'c');
  const { server, base, create } = await startGames(db);

  try {
    assert.deepEqual(Object.keys(plans), ['free', 'paper3', 'paper6']);
    assert.deepEqual(plans.free, { ram: 1, players: 4, cents: 0, slots: 3 });
    assert.deepEqual(plans.paper6, { ram: 6, players: 25, cents: 750, slots: 1 });

    // Retired plans cannot be ordered any more.
    for (const retired of ['paper5', 'paper7']) {
      const response = await create('a', { slug: `old-${retired}`, plan: retired });
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /Избери план/);
    }
    assert.equal((await create('a', { slug: 'no-plan' })).status, 400);

    // Free (Brick): no payment, starts straight away, only 3 places.
    const brick = await create('a', { slug: 'brick-one', plan: 'free' });
    assert.equal(brick.status, 202);
    const brickBody = await brick.json();
    assert.equal(brickBody.checkoutUrl, undefined);
    assert.equal(brickBody.available.free, 2);
    assert.equal((await create('b', { slug: 'brick-two', plan: 'free' })).status, 202);
    assert.equal((await create('c', { slug: 'brick-three', plan: 'free' })).status, 202);
    assert.equal((await create('c', { slug: 'brick-four', plan: 'free' })).status, 409);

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
    assert.deepEqual(dashboard.available, { free: 0, paper3: 3, paper6: 0 });
  } finally {
    server.close();
  }
});

test('servers on retired plans still show their own RAM and price', async () => {
  const db = openDatabase(':memory:');
  addUsers(db, 'old');
  db.prepare("INSERT INTO games (id, user_id, slug, port, state, plan, provider) VALUES ('g', 'old', 'legacy', 25567, 'started', 'paper7', 'mcsmanager')").run();
  const { server, base } = await startGames(db);
  try {
    const { game } = await (await fetch(`${base}/servers`, { headers: { 'x-user': 'old' } })).json();
    assert.equal(game.plan, 'paper7');
    assert.deepEqual(game.planInfo, { ram: 7, players: 30, cents: 750, slots: 0 });
  } finally {
    server.close();
  }
});
