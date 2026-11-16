import { randomBytes, createHash } from 'node:crypto';
import { Router } from 'express';

export function adminAuth(env) {
  const router = Router();
  const sessions = new Map();
  const attempts = new Map();
  const duration = 8 * 60 * 60 * 1000;
  const cookie = { httpOnly: true, sameSite: 'lax', secure: env.SECURE_COOKIE !== 'false', path: '/' };
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  function sessionKey(req) {
    return digest(req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith('funmov-admin='))?.slice(13) || '');
  }
  function requireAdmin(req, res, next) {
    const key = sessionKey(req);
    if ((sessions.get(key) || 0) <= Date.now()) {
      sessions.delete(key);
      return res.status(401).json({ error: 'Please log in.' });
    }
    next();
  }
  router.post('/login', (req, res) => {
    const now = Date.now();
    for (const [key, expiry] of sessions) if (expiry <= now) sessions.delete(key);
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    const entry = attempts.get(req.ip) || { count: 0, until: now + 15 * 60 * 1000 };
    if (entry.count >= 10) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
    if (req.body?.username !== 'admin' || req.body?.password !== 'pass123') {
      entry.count++;
      attempts.set(req.ip, entry);
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    attempts.delete(req.ip);
    sessions.delete(sessionKey(req));
    const token = randomBytes(32).toString('hex');
    sessions.set(digest(token), now + duration);
    res.cookie('funmov-admin', token, { ...cookie, maxAge: duration });
    res.json({ username: 'admin' });
  });
  router.get('/me', requireAdmin, (_req, res) => res.json({ username: 'admin' }));
  router.post('/logout', (req, res) => {
    sessions.delete(sessionKey(req));
    res.clearCookie('funmov-admin', cookie);
    res.sendStatus(204);
  });
  return { router, requireAdmin };
}
