import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { openDatabase } from '../src/database.js';
import { userAuth } from '../src/auth.js';

test('register, login, protect routes and logout with username and password', async () => {
  const db = openDatabase(':memory:');
  const auth = userAuth(db, { SECURE_COOKIE: 'false' });
  const app = express();
  app.use(express.json(), auth.router);
  app.get('/protected', auth.requireUser, (req, res) => res.json(req.account));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const cookieOf = (response) => response.headers.get('set-cookie').split(';')[0];
  try {
    assert.equal((await fetch(base + '/protected')).status, 401);
    assert.equal((await post('/register', { username: 'a', password: 'secret1' })).status, 400);
    assert.equal((await post('/register', { username: 'steve', password: '123' })).status, 400);

    const registered = await post('/register', { username: 'Steve', password: 'secret1' });
    assert.equal(registered.status, 200);
    assert.match(registered.headers.get('set-cookie'), /HttpOnly/);
    const first = await fetch(base + '/protected', { headers: { cookie: cookieOf(registered) } });
    assert.equal(first.status, 200);
    const account = await first.json();
    assert.equal(account.username, 'Steve');

    assert.equal((await post('/register', { username: 'steve', password: 'other12' })).status, 409);
    assert.equal((await post('/login', { username: 'steve', password: 'wrong12' })).status, 401);
    assert.equal((await post('/login', { username: 'nobody', password: 'secret1' })).status, 401);

    const login = await post('/login', { username: 'steve', password: 'secret1' });
    assert.equal(login.status, 200);
    const cookie = cookieOf(login);
    const again = await (await fetch(base + '/protected', { headers: { cookie } })).json();
    assert.equal(again.id, account.id);

    await post('/logout', {}, { cookie });
    assert.equal((await fetch(base + '/protected', { headers: { cookie } })).status, 401);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
