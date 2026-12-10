import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';

const hashPassword = promisify(scrypt);
const COOKIE = 'funmov-session';
const DURATION = 30 * 24 * 60 * 60 * 1000;
const USERNAME = /^[A-Za-z0-9_]{3,20}$/;

export async function makePasswordHash(password) {
  const salt = randomBytes(16);
  const hash = await hashPassword(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function checkPassword(password, stored) {
  const [kind, salt, expected] = String(stored).split('$');
  if (kind !== 'scrypt' || !salt || !expected) return false;
  const actual = await hashPassword(password, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(actual, Buffer.from(expected, 'hex'));
}

/** The admin is the account named ADMIN_USERNAME (see ensureAdmin below). */
export function isAdmin(env, account) {
  return Boolean(env.ADMIN_USERNAME) && account?.username?.toLowerCase() === env.ADMIN_USERNAME.trim().toLowerCase();
}

export function userAuth(db, env) {
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username COLLATE NOCASE)`);
  const router = Router();
  const attempts = new Map();
  const cookie = { httpOnly: true, sameSite: 'lax', secure: env.SECURE_COOKIE !== 'false', path: '/' };
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  const findUser = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE');
  const findSession = db.prepare('SELECT users.id, users.username, sessions.expires FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.id = ?');
  const addSession = db.prepare('INSERT INTO sessions (id, user_id, expires) VALUES (?, ?, ?)');
  const dropSession = db.prepare('DELETE FROM sessions WHERE id = ?');
  const addUser = db.prepare('INSERT INTO users (id, email, username, password_hash) VALUES (?, ?, ?, ?)');
  // Real hash of a random value, so unknown usernames take as long as wrong passwords.
  const dummyHash = makePasswordHash(randomBytes(16).toString('hex'));

  // Creates the admin account from ADMIN_USERNAME / ADMIN_PASSWORD on start, and
  // resets its password when the setting changes. The password lives only in the
  // server's settings file, never in the repository. /register refuses the admin
  // name, so nobody can take it before this runs.
  async function ensureAdmin() {
    const name = env.ADMIN_USERNAME?.trim();
    const password = env.ADMIN_PASSWORD;
    if (!name || !password) return;
    if (password.length < 8) {
      console.error('ADMIN_PASSWORD must have at least 8 characters; the admin account was not set up.');
      return;
    }
    const user = findUser.get(name);
    if (!user) {
      const id = randomUUID();
      addUser.run(id, `admin-${id}@local.invalid`, name, await makePasswordHash(password));
    } else if (!(await checkPassword(password, user.password_hash))) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await makePasswordHash(password), user.id);
    }
  }
  const ready = ensureAdmin().catch((error) => console.error('Admin account setup failed', error.message));

  function sessionKey(req) {
    const token = req.headers.cookie?.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return token ? digest(token) : null;
  }

  function requireUser(req, res, next) {
    const key = sessionKey(req);
    const session = key && findSession.get(key);
    if (!session || session.expires <= Date.now()) {
      if (session) dropSession.run(key);
      return res.status(401).json({ error: 'Влез в акаунта си.' });
    }
    req.account = { id: session.id, username: session.username };
    next();
  }

  function limited(req, res) {
    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip);
    const entry = attempts.get(req.ip) || { count: 0, until: now + 15 * 60 * 1000 };
    attempts.set(req.ip, entry);
    if (entry.count >= 10) {
      res.status(429).json({ error: 'Твърде много опити. Опитай отново по-късно.' });
      return true;
    }
    entry.count++;
    return false;
  }

  function startSession(req, res, user) {
    const old = sessionKey(req);
    if (old) dropSession.run(old);
    db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
    const token = randomBytes(32).toString('hex');
    addSession.run(digest(token), user.id, Date.now() + DURATION);
    res.cookie(COOKIE, token, { ...cookie, maxAge: DURATION });
    res.json({ username: user.username });
  }

  function credentials(req) {
    const { username, password } = req.body || {};
    return typeof username === 'string' && typeof password === 'string' ? { username: username.trim(), password } : null;
  }

  router.post('/register', async (req, res) => {
    if (limited(req, res)) return;
    const input = credentials(req);
    if (!input || !USERNAME.test(input.username)) {
      return res.status(400).json({ error: 'Потребителското име трябва да е 3–20 латински букви, цифри или _.' });
    }
    if (input.password.length < 6 || input.password.length > 128) {
      return res.status(400).json({ error: 'Паролата трябва да е между 6 и 128 символа.' });
    }
    if (isAdmin(env, input)) return res.status(409).json({ error: 'Това потребителско име вече е заето.' });
    const hash = await makePasswordHash(input.password);
    const id = randomUUID();
    try {
      addUser.run(id, `user-${id}@local.invalid`, input.username, hash);
    } catch (error) {
      if (error.code === 'ERR_SQLITE_ERROR' && /UNIQUE/.test(error.message)) {
        return res.status(409).json({ error: 'Това потребителско име вече е заето.' });
      }
      throw error;
    }
    startSession(req, res, { id, username: input.username });
  });

  router.post('/login', async (req, res) => {
    if (limited(req, res)) return;
    const input = credentials(req);
    const user = input && findUser.get(input.username);
    const valid = await checkPassword(input?.password ?? '', user?.password_hash || await dummyHash);
    if (!user || !valid) return res.status(401).json({ error: 'Грешно потребителско име или парола.' });
    attempts.delete(req.ip);
    startSession(req, res, user);
  });

  router.get('/me', requireUser, (req, res) => res.json({ username: req.account.username, admin: isAdmin(env, req.account) }));

  router.post('/logout', (req, res) => {
    const key = sessionKey(req);
    if (key) dropSession.run(key);
    res.clearCookie(COOKIE, cookie);
    res.sendStatus(204);
  });

  return { router, requireUser, ready };
}
