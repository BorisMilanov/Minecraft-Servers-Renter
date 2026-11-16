import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { adminAuth } from '../src/adminAuth.js';
test('admin login rejects invalid credentials, protects routes, and revokes logout session', async () => {
 const app = express(); const auth = adminAuth({SECURE_COOKIE:'false'});
 app.use(express.json(), auth.router); app.get('/protected', auth.requireAdmin, (_q,r)=>r.sendStatus(200));
 const server = app.listen(0, '127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
 const base = `http://127.0.0.1:${server.address().port}`;
 try {
  assert.equal((await fetch(base+'/protected')).status,401);
  const post = (password)=>fetch(base+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password})});
  assert.equal((await post('wrong')).status,401);
  const login = await post('pass123'); assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.match(login.headers.get('set-cookie'),/HttpOnly/);
  assert.equal((await fetch(base+'/protected',{headers:{cookie}})).status,200);
  await fetch(base+'/logout',{method:'POST',headers:{cookie}});
  assert.equal((await fetch(base+'/protected',{headers:{cookie}})).status,401);
 } finally { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); }
});
