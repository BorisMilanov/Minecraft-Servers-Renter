import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { openDatabase } from '../src/database.js';
import { createBilling } from '../src/billing.js';

test('Stripe checkout uses server prices and provisions once after verified payment', async () => {
  const db = openDatabase(':memory:');
  db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run('user', 'test@example.com', 'hash');
  db.prepare("INSERT INTO games (id,user_id,slug,port,state,plan) VALUES ('game','user','test',25566,'checkout','paper4')").run();
  let paid = false;
  let status = 'active';
  let provisions = 0;
  let stops = 0;
  let created = 0;
  const client = {
    checkout: { sessions: {
      async create(params, options) {
        created++;
        assert.equal(params.mode, 'subscription');
        assert.equal(Object.hasOwn(params, 'payment_method_types'), false);
        assert.equal(params.line_items[0].price_data.unit_amount, 420);
        assert.equal(params.line_items[0].price_data.recurring.interval, 'month');
        assert.equal(options.idempotencyKey, 'funmov-checkout-v2-game');
        return { id: 'cs_test', status: 'open', url: 'https://checkout.stripe.com/test' };
      },
      async retrieve() {
        return { status: paid ? 'complete' : 'open', payment_status: paid ? 'paid' : 'unpaid',
          client_reference_id: 'game', subscription: 'sub_test', customer: 'cus_test', url: 'https://checkout.stripe.com/test' };
      },
    } },
    subscriptions: { async retrieve() {
      return { status, metadata: { gameId: 'game' }, items: { data: [{
        quantity: 1, price: { currency: 'eur', unit_amount: 420, recurring: { interval: 'month', interval_count: 1 } },
      }] } };
    } },
    webhooks: new Stripe('sk_test_placeholder').webhooks,
  };
  const billing = createBilling(db, { STRIPE_SECRET_KEY: 'test', STRIPE_WEBHOOK_SECRET: 'whsec_test', PUBLIC_URL: 'https://example.com' },
    { async stop() { stops++; } }, async (game) => {
      provisions++;
      assert.equal(game.plan, 'paper4');
      db.prepare("UPDATE games SET state = 'started' WHERE id = ?").run(game.id);
    }, client);
  const game = db.prepare('SELECT * FROM games').get();
  await Promise.all([billing.checkout(game, 'test@example.com'), billing.checkout(game, 'test@example.com')]);
  assert.equal(created, 1);
  await billing.sync('game');
  assert.equal(provisions, 0);
  paid = true;
  await Promise.all([billing.sync('game'), billing.sync('game')]);
  assert.equal(provisions, 1);
  status = 'past_due';
  await billing.sync('game');
  assert.equal(stops, 1);
  assert.equal(db.prepare('SELECT state FROM games').get().state, 'suspended');
  status = 'active';
  await billing.sync('game');
  assert.equal(provisions, 2);
  let response;
  await billing.webhook({ body: Buffer.from('{}'), get: () => 'invalid' },
    { sendStatus(code) { response = code; } });
  assert.equal(response, 400);
  db.close();
});

