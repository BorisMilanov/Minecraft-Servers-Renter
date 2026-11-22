import Stripe from 'stripe';
import { plans } from './plans.js';

export function createBilling(db, env, host, provision, client) {
  const ready = Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.PUBLIC_URL);
  const stripe = client || (ready ? new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 20000 }) : null);
  const origin = env.PUBLIC_URL ? new URL(env.PUBLIC_URL).origin : '';
  const get = (id) => db.prepare('SELECT * FROM games WHERE id = ?').get(id);
  const locks = new Map();

  function exclusive(id, work) {
    const previous = locks.get(id) || Promise.resolve();
    const next = previous.catch(() => {}).then(work);
    locks.set(id, next);
    return next.finally(() => { if (locks.get(id) === next) locks.delete(id); });
  }

  async function checkout(game, email) {
    if (!ready) throw new Error('Stripe payments are not configured.');
    return exclusive(game.id, async () => {
      game = get(game.id);
      if (game.state !== 'checkout') throw new Error('This server already has a subscription.');
      let session;
      if (game.checkout_id) session = await stripe.checkout.sessions.retrieve(game.checkout_id);
      else {
        const plan = plans[game.plan];
        session = await stripe.checkout.sessions.create({
          mode: 'subscription',
          customer_email: email, client_reference_id: game.id,
          metadata: { gameId: game.id },
          subscription_data: { metadata: { gameId: game.id } },
          line_items: [{ quantity: 1, price_data: {
            currency: 'eur', unit_amount: plan.cents, recurring: { interval: 'month' },
            product_data: { name: `MinecraftRenter Paper ${plan.ram} GB · ${plan.players} players` },
          } }],
          success_url: `${origin}/account?payment=success`,
          cancel_url: `${origin}/account?payment=cancelled`,
        }, { idempotencyKey: `funmov-checkout-v2-${game.id}` });
        db.prepare('UPDATE games SET checkout_id = ? WHERE id = ?').run(session.id, game.id);
      }
      if (session.status !== 'open' || !session.url) throw new Error('Payment is being verified. Refresh your account.');
      return session.url;
    });
  }

  async function sync(id, retry = false) {
    if (!ready) return;
    return exclusive(id, async () => {
      let game = get(id);
      if (!game || game.plan === 'free' || game.payment_provider !== 'stripe') return;
      if (!game.subscription_id) {
        if (!game.checkout_id) return;
        const session = await stripe.checkout.sessions.retrieve(game.checkout_id);
        if (session.status === 'expired') {
          db.prepare("DELETE FROM games WHERE id = ? AND state = 'checkout'").run(id);
          return;
        }
        if (session.status !== 'complete' || session.payment_status !== 'paid') return;
        if (session.client_reference_id !== id || !session.subscription) throw new Error('Invalid checkout ownership.');
        db.prepare('UPDATE games SET subscription_id = ?, customer_id = ? WHERE id = ?')
          .run(session.subscription, session.customer, id);
        game = get(id);
      }
      // Retrieve current state so delayed or repeated events cannot restore expired access.
      const subscription = await stripe.subscriptions.retrieve(game.subscription_id);
      const items = subscription.items.data;
      const price = items[0]?.price;
      const plan = plans[game.plan];
      const entitled = subscription.status === 'active' && subscription.metadata.gameId === id &&
        items.length === 1 && items[0].quantity === 1 && price.currency === 'eur' &&
        price.unit_amount === plan.cents && price.recurring?.interval === 'month' &&
        price.recurring.interval_count === 1;
      db.prepare('UPDATE games SET billing_status = ? WHERE id = ?').run(subscription.status, id);
      if (entitled && (['checkout', 'suspended'].includes(game.state) || (retry && game.state === 'failed'))) {
        db.prepare("UPDATE games SET state = 'provisioning' WHERE id = ?").run(id);
        await provision(get(id));
      } else if (!entitled && ['started', 'failed', 'provisioning'].includes(game.state)) {
        await host.stop(game);
        db.prepare("UPDATE games SET state = 'suspended' WHERE id = ?").run(id);
      }
    });
  }

  return {
    ready, checkout, sync,
    async remove(game) {
      return exclusive(game.id, async () => {
        game = get(game.id);
        if (!game) return;
        if (['checkout', 'provisioning'].includes(game.state)) throw new Error('Finish or cancel checkout before deletion.');
        db.prepare("UPDATE games SET state = 'deleting' WHERE id = ?").run(game.id);
        if (game.subscription_id) {
          if (!ready) throw new Error('Stripe must be configured to cancel this subscription.');
          const subscription = await stripe.subscriptions.retrieve(game.subscription_id);
          if (subscription.status !== 'canceled') await stripe.subscriptions.cancel(game.subscription_id);
        }
        await host.remove(game);
        db.prepare('DELETE FROM games WHERE id = ?').run(game.id);
      });
    },
    async cancelCheckout(game) {
      if (!ready) throw new Error('Stripe payments are not configured.');
      return exclusive(game.id, async () => {
        game = get(game.id);
        if (!game || game.state !== 'checkout' || !game.checkout_id) throw new Error('Resume checkout before cancelling.');
        const session = await stripe.checkout.sessions.retrieve(game.checkout_id);
        if (session.status === 'complete') throw new Error('Payment has already completed.');
        if (session.status === 'open') await stripe.checkout.sessions.expire(game.checkout_id);
        db.prepare("DELETE FROM games WHERE id = ? AND state = 'checkout'").run(game.id);
      });
    },
    async portal(game) {
      if (!ready || !game.customer_id) throw new Error('No Stripe subscription found.');
      return (await stripe.billingPortal.sessions.create({
        customer: game.customer_id, return_url: `${origin}/account`,
      })).url;
    },
    async webhook(req, res) {
      if (!ready) return res.sendStatus(503);
      let event;
      try {
        event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET);
      } catch { return res.sendStatus(400); }
      try {
        const object = event.data.object;
        if (event.type.startsWith('checkout.session.')) {
          const game = db.prepare('SELECT id FROM games WHERE checkout_id = ?').get(object.id);
          if (game) await sync(game.id);
        } else if (event.type.startsWith('customer.subscription.')) {
          const game = db.prepare('SELECT id FROM games WHERE subscription_id = ?').get(object.id);
          if (game) await sync(game.id);
        }
        return res.sendStatus(200);
      } catch {
        return res.sendStatus(500);
      }
    },
    async reconcile() {
      if (!ready) return;
      for (const game of db.prepare("SELECT id FROM games WHERE plan != 'free' AND payment_provider = 'stripe'").all()) {
        try { await sync(game.id); }
        catch (error) { console.error('Billing reconciliation failed', game.id, error.type || error.name); }
      }
    },
  };
}


