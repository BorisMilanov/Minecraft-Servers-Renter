import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';

const derive = promisify(scrypt);
const ttl = 86400;
const claims = { issuer: 'funmov.uk', audience: 'funmov-client' };
const hash = (password, salt) => derive(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const now = () => Math.floor(Date.now() / 1000);

export function createAuth(db, env) {
  const secret = env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('Set JWT_SECRET to a random secret of at least 32 bytes.');
  const secure = env.SECURE_COOKIE !== 'false';
  const name = secure ? '__Host-funmov' : 'funmov';
  const cookie = { httpOnly: true, secure, sameSite: 'lax', path: '/' };
  const router = Router();

  function session(req) {
    const prefix = `${name}=`;
    const token = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
    if (!token) return;
    let payload;
    try {
      payload = jwt.verify(token.slice(prefix.length), secret, { ...claims, algorithms: ['HS256'] });
    } catch {
      return;
    }
    if (typeof payload.jti !== 'string' || typeof payload.sub !== 'string') return;
    return db.prepare(`
      SELECT users.id, users.email, sessions.id AS session_id FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.id = ? AND users.id = ? AND sessions.expires > ?
    `).get(payload.jti, payload.sub, now());
  }

  function signedIn(req, res, next) {
    req.account = session(req);
    if (!req.account) return res.status(401).json({ error: 'Влез в акаунта си.' });
    next();
  }

  function issueSession(req, res, account, status = 200) {
    const id = randomUUID();
    const previous = session(req);
    if (previous) db.prepare('DELETE FROM sessions WHERE id = ?').run(previous.session_id);
    db.prepare('DELETE FROM sessions WHERE expires <= ?').run(now());
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(id, account.id, now() + ttl);
    const token = jwt.sign({}, secret, { ...claims, algorithm: 'HS256', jwtid: id, subject: account.id, expiresIn: ttl });
    res.cookie(name, token, { ...cookie, maxAge: ttl * 1000 });
    res.status(status).json({ email: account.email });
  }

  router.use('/auth', rateLimit({
    windowMs: 15 * 60 * 1000, limit: 25, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Твърде много опити. Опитай отново по-късно.' },
  }));

  router.post('/auth/register', async (req, res) => {
    const { email, password } = credentials(req.body);
    if (!email || !password) {
      return res.status(400).json({ error: 'Въведи валиден имейл и непразна парола до 128 символа.' });
    }
    const salt = randomBytes(16).toString('hex');
    const digest = await hash(password, salt);
    const id = randomUUID();
    const result = db.prepare('INSERT INTO users VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING')
      .run(id, email, `${salt}:${digest.toString('hex')}`);
    if (!result.changes) return res.status(409).json({ error: 'Този имейл вече има акаунт.' });
    issueSession(req, res, { id, email }, 201);
  });

  router.post('/auth/login', async (req, res) => {
    const { email, password } = credentials(req.body);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const [salt, digest] = (user?.password_hash || `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
    const matches = timingSafeEqual(await hash(password, salt), Buffer.from(digest, 'hex'));
    if (!user || !matches || !password) return res.status(401).json({ error: 'Грешен имейл или парола.' });
    issueSession(req, res, user);
  });

  router.post('/auth/logout', (req, res) => {
    const user = session(req);
    if (user) db.prepare('DELETE FROM sessions WHERE id = ?').run(user.session_id);
    res.clearCookie(name, cookie).status(204).end();
  });
  router.get('/me', signedIn, (req, res) => res.json({ email: req.account.email }));
  return { router, signedIn };
}

function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  return {
    email: email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '',
    password: typeof body?.password === 'string' && body.password.length <= 128 ? body.password : '',
  };
}
