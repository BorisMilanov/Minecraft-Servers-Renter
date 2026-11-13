import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { minecraft, validSlug } from './minecraft.js';

export function gameRoutes(db, env, signedIn) {
  const router = Router();
  const host = minecraft(env);
  const first = Number(env.GAME_PORT_START || 25566);
  const last = Number(env.GAME_PORT_END || 25570);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1024 || last > 65535 || last < first) {
    throw new Error('Invalid Minecraft port range.');
  }
  db.exec("UPDATE games SET state = 'failed' WHERE state = 'provisioning'");
  const find = db.prepare('SELECT * FROM games WHERE user_id = ?');
  const setState = db.prepare('UPDATE games SET state = ? WHERE id = ?');

  function dashboard(userId) {
    const game = find.get(userId);
    return { enabled: host.enabled, version: host.version, game: game ? {
      slug: game.slug, address: host.address(game), state: game.state,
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

  router.use('/servers', signedIn);
  router.get('/servers', (req, res) => res.json(dashboard(req.account.id)));
  router.post('/servers', (req, res) => {
    if (!host.enabled) return res.status(503).json({ error: 'Създаването на сървъри още се настройва.' });
    const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
    if (!validSlug(slug, host.target)) return res.status(400).json({ error: 'Въведи име от 3 до 24 латински букви, цифри или тирета. Започни и завърши с буква или цифра.' });
    if (req.body?.acceptEula !== true) return res.status(400).json({ error: 'Приеми Minecraft EULA.' });
    if (find.get(req.account.id)) return res.status(409).json({ error: 'Всеки акаунт има един безплатен сървър.' });
    if (db.prepare('SELECT 1 FROM games WHERE slug = ?').get(slug)) return res.status(409).json({ error: 'Това име вече е заето.' });
    const used = new Set(db.prepare('SELECT port FROM games').all().map(({ port }) => port));
    let port = first;
    while (used.has(port)) port++;
    if (port > last) return res.status(409).json({ error: 'Всички места са заети.' });
    const game = { id: randomUUID(), slug, port, provider: host.provider };
    db.prepare("INSERT INTO games (id, user_id, slug, port, state, provider) VALUES (?, ?, ?, ?, 'provisioning', ?)")
      .run(game.id, req.account.id, slug, port, game.provider);
    void provision(game);
    res.status(202).json(dashboard(req.account.id));
  });
  router.post('/servers/retry', (req, res) => {
    if (!host.enabled) return res.status(503).json({ error: 'Създаването на сървъри още се настройва.' });
    const game = find.get(req.account.id);
    if (game?.state !== 'failed') return res.status(409).json({ error: 'Няма прекъсната заявка за повторение.' });
    setState.run('provisioning', game.id);
    void provision(game);
    res.status(202).json(dashboard(req.account.id));
  });
  return router;
}
