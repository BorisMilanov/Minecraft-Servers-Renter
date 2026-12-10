import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { minecraft, validSlug } from './minecraft.js';
import { plans, planFor } from './plans.js';
import { serverKinds } from './serverKinds.js';
import { createBilling } from './billing.js';

function checkoutUnavailable(res, error) {
  console.error('Stripe checkout failed', {
    type: error.type || error.name,
    code: error.code,
    status: error.statusCode,
    requestId: error.requestId,
    parameter: error.param,
  });
  return res.status(502).json({ error: 'Checkout is unavailable. Please retry from your account.' });
}

export function gameRoutes(db, env, { stripe } = {}) {
  const router = Router();
  const host = minecraft(env);
  const first = Number(env.GAME_PORT_START || 25567);
  const last = Number(env.GAME_PORT_END || 25570);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1024 || last > 65535 || last < first) {
    throw new Error('Invalid Minecraft port range.');
  }
  db.exec("UPDATE games SET state = 'failed' WHERE state = 'provisioning'");
  const find = db.prepare('SELECT * FROM games WHERE user_id = ?');
  const setState = db.prepare('UPDATE games SET state = ? WHERE id = ?');
  const billing = createBilling(db, env, host, provision, stripe);
  const reconcileStripe = billing.reconcile;
  billing.reconcile = async () => {
    await reconcileStripe();
    const expired = db.prepare("SELECT * FROM games WHERE payment_provider != 'stripe' AND paid_until <= ? AND state = 'started'");
    for (const game of expired.all(Date.now())) {
      try {
        await host.stop(game);
        db.prepare("UPDATE games SET state = 'suspended' WHERE id = ? AND state = 'started'").run(game.id);
      } catch {
        console.error('Could not stop expired prepaid server', game.id);
      }
    }
  };
  router.billing = billing;

  function selected(req) {
    const id = req.query.gameId;
    return id ? db.prepare('SELECT * FROM games WHERE user_id = ? AND id = ?').get(req.account.id, id) : find.get(req.account.id);
  }

  // Free places per plan. Every server row counts, including pending checkouts,
  // until it is deleted (expired checkouts are removed by billing).
  const countByPlan = db.prepare("SELECT COALESCE(plan, 'free') AS plan, COUNT(*) AS used FROM games GROUP BY 1");
  function available() {
    const used = Object.fromEntries(countByPlan.all().map((row) => [row.plan, row.used]));
    return Object.fromEntries(Object.entries(plans).map(([id, plan]) => [id, Math.max(0, plan.slots - (used[id] || 0))]));
  }

  function dashboard(userId, gameId) {
    const all = find.all(userId);
    const game = gameId ? all.find((item) => item.id === gameId) : all[0];
    return { games: all.map(({ id, slug, state, kind }) => ({ id, slug, state, kind })), enabled: host.enabled, billingReady: billing.ready, plans, available: available(), version: host.version, game: game ? {
      id: game.id, slug: game.slug, address: host.address(game), state: game.state, kind: game.kind,
      // Also covers retired plans (free), which are not in `plans` any more.
      planInfo: planFor(game.plan),
      plan: game.plan, billingStatus: game.billing_status, hasSubscription: Boolean(game.customer_id),
      paymentProvider: game.payment_provider,
      canManageWhitelist: host.canManageWhitelist(game),
    } : null };
  }

  async function provision(game) {
    try {
      await host.provision(game);
      setState.run('started', game.id);
    } catch (error) {
      setState.run('failed', game.id);
      console.error('Minecraft provisioning failed', game.id, error.stderr?.trim() || error.message);
    }
  }

  router.get('/servers', (req, res) => res.json(dashboard(req.account.id, req.query.gameId)));
  router.post('/servers/delete', async (req, res) => {
    const game = selected(req);
    if (!game || req.body?.confirm !== game.slug) return res.status(400).json({ error: 'Enter the server name to confirm deletion.' });
    try {
      await billing.remove(game);
      return res.json(dashboard(req.account.id, req.query.gameId));
    } catch {
      return res.status(409).json({ error: 'Deletion is pending. Retry shortly. Check hosting and Stripe configuration if it persists.' });
    }
  });
  router.post('/servers/cancel-checkout', async (req, res) => {
    const game = selected(req);
    if (!game || game.payment_provider !== 'stripe' || game.state !== 'checkout') return res.status(409).json({ error: 'No pending checkout.' });
    try {
      await billing.cancelCheckout(game);
      return res.json(dashboard(req.account.id, req.query.gameId));
    } catch {
      return res.status(409).json({ error: 'Checkout could not be cancelled. Resume checkout or refresh your account.' });
    }
  });
  router.post('/servers/checkout', async (req, res) => {
    const game = selected(req);
    if (!game || game.payment_provider !== 'stripe' || game.state !== 'checkout') {
      return res.status(409).json({ error: 'No pending checkout.' });
    }
    try { return res.json({ checkoutUrl: await billing.checkout(game, req.account.email) }); }
    catch (error) { return checkoutUnavailable(res, error); }
  });
  router.post('/servers/billing', async (req, res) => {
    const game = selected(req);
    if (!game?.customer_id) return res.status(409).json({ error: 'No Stripe subscription found.' });
    try { return res.json({ checkoutUrl: await billing.portal(game) }); }
    catch { return res.status(502).json({ error: 'Stripe billing is unavailable. Please retry.' }); }
  });
  router.get('/servers/whitelist', async (req, res) => {
    const game = selected(req);
    if (game?.state !== 'started' || !host.canManageWhitelist(game)) {
      return res.status(409).json({ error: 'Управлението на whitelist е недостъпно.' });
    }
    try {
      return res.json({ players: await host.whitelistNames(game) });
    } catch {
      return res.status(502).json({ error: 'Whitelist не можа да се зареди.' });
    }
  });
  router.post('/servers/whitelist', async (req, res) => {
    const game = selected(req);
    if (game?.state !== 'started' || !host.canManageWhitelist(game)) {
      return res.status(409).json({ error: 'Управлението на whitelist е недостъпно.' });
    }
    const { action, player } = req.body ?? {};
    const toggle = action === 'on' || action === 'off';
    const edit = (action === 'add' || action === 'remove') &&
      typeof player === 'string' && /^[a-zA-Z0-9_]{3,16}$/.test(player);
    if (!toggle && !edit) return res.status(400).json({ error: 'Невалидна заявка.' });
    try {
      const confirmed = await host.whitelist(game, action, player);
      if (!confirmed) return res.status(409).json({ error: 'Minecraft не потвърди промяната. Провери точното Java име на играча.' });
      return res.status(204).end();
    } catch (error) {
      console.error('Minecraft whitelist management failed', game.id, error.message);
      return res.status(502).json({ error: 'Командата за whitelist не можа да се изпрати.' });
    }
  });
  router.post('/servers', async (req, res) => {
    if (!host.enabled) return res.status(503).json({ error: 'Създаването на сървъри още се настройва.' });
    const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
    if (!validSlug(slug, host.target, host.domain)) return res.status(400).json({ error: 'Въведи име от 3 до 24 латински букви, цифри или тирета. Започни и завърши с буква или цифра.' });
    if (req.body?.acceptEula !== true) return res.status(400).json({ error: 'Приеми Minecraft EULA.' });
    // Retired plans (see plans.js) are not in `plans`, so they are rejected here.
    const plan = req.body?.plan;
    if (typeof plan !== 'string' || !Object.hasOwn(plans, plan)) return res.status(400).json({ error: 'Избери план.' });
    const paid = plans[plan].cents > 0;
    const kind = req.body?.kind ?? 'survival';
    if (typeof kind !== 'string' || !Object.hasOwn(serverKinds, kind)) return res.status(400).json({ error: 'Невалиден тип сървър.' });
    if (paid && !billing.ready) return res.status(503).json({ error: 'Payments are not configured.' });
    // No await between this check and the INSERT below, so two requests cannot both take the last place.
    if (available()[plan] <= 0) return res.status(409).json({ error: 'Няма свободни места за този план. Избери друг план.' });
    if (db.prepare('SELECT 1 FROM games WHERE slug = ?').get(slug)) return res.status(409).json({ error: 'Това име вече е заето.' });
    const used = new Set(db.prepare('SELECT port FROM games').all().map(({ port }) => port));
    let port = first;
    while (used.has(port)) port++;
    if (port > last) return res.status(409).json({ error: 'Всички места са заети.' });
    // Paid servers are reserved until Stripe confirms the payment; free ones start now.
    const game = { id: randomUUID(), slug, port, provider: host.provider, plan, kind, state: paid ? 'checkout' : 'provisioning' };
    db.prepare("INSERT INTO games (id, user_id, slug, port, state, provider, plan, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(game.id, req.account.id, slug, port, game.state, game.provider, plan, kind);
    if (paid) {
      try { return res.json({ ...dashboard(req.account.id, game.id), checkoutUrl: await billing.checkout(game, req.account.email) }); }
      catch (error) { return checkoutUnavailable(res, error); }
    }
    void provision(game);
    res.status(202).json(dashboard(req.account.id, game.id));
  });
  router.post('/servers/retry', async (req, res) => {
    if (!host.enabled) return res.status(503).json({ error: 'Създаването на сървъри още се настройва.' });
    const game = selected(req);
    if (game?.state !== 'failed') return res.status(409).json({ error: 'Няма прекъсната заявка за повторение.' });
    if (game.plan !== 'free' && game.payment_provider !== 'stripe') return res.status(409).json({ error: 'Payment is required.' });
    if (game.plan !== 'free' && game.payment_provider === 'stripe') {
      await billing.sync(game.id, true);
      return res.json(dashboard(req.account.id, req.query.gameId));
    }
    setState.run('provisioning', game.id);
    void provision(game);
    res.status(202).json(dashboard(req.account.id, game.id));
  });

  // Public list of running servers, mounted before login is required (index.js).
  // Player counts are cached so visitors cannot flood MCSManager with requests.
  const publicRouter = Router();
  const statusCache = new Map();
  async function liveStatus(game) {
    const cached = statusCache.get(game.id);
    if (cached && Date.now() - cached.at < 15000) return cached.value;
    let value = null;
    try { value = await host.status(game); } catch { /* Shown as "unknown" on the page. */ }
    statusCache.set(game.id, { at: Date.now(), value });
    return value;
  }
  const running = db.prepare("SELECT id, slug, port, plan, kind, provider FROM games WHERE state = 'started' ORDER BY slug");
  publicRouter.get('/public/servers', async (_req, res) => {
    const rows = running.all();
    for (const id of statusCache.keys()) if (!rows.some((row) => row.id === id)) statusCache.delete(id);
    const list = await Promise.all(rows.map(async (game) => {
      const status = await liveStatus(game);
      const plan = planFor(game.plan);
      return {
        slug: game.slug, kind: game.kind, plan: game.plan, address: host.address(game), ram: plan.ram,
        online: status ? status.online : null, players: status?.players ?? null, maxPlayers: status?.maxPlayers ?? plan.players,
      };
    }));
    res.json({ version: host.version, servers: list });
  });
  router.public = publicRouter;
  return router;
}


