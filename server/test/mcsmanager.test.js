import assert from 'node:assert/strict';
import test from 'node:test';
import { minecraft } from '../src/minecraft.js';
import { createMcsManager } from '../src/mcsmanager.js';

test('creates and starts a 1 GB free (Brick) instance on the selected MCSManager node and reuses it on retry', async () => {
  let config;
  let starts = 0;
  let creates = 0;
  const service = minecraft({ MINECRAFT_ENABLED: 'true', MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon' },
    () => assert.fail('Express must not call Docker for MCSManager orders'),
    async (url, options) => {
      assert.equal(url.origin, 'http://127.0.0.1:23333');
      assert.equal(url.searchParams.get('daemonId'), 'daemon');
      assert.equal(url.searchParams.get('apikey'), 'key');
      const instanceUuid = 'existing-id';
      let data;
      if (url.pathname.endsWith('remote_service_instances')) {
        data = { data: config ? [{ instanceUuid, config }] : [] };
      } else if (options.method === 'POST' && url.pathname === '/api/instance') {
        creates++;
        config = JSON.parse(options.body);
        data = { instanceUuid };
      } else {
        assert.equal(url.searchParams.get('uuid'), instanceUuid);
        if (url.pathname.endsWith('/open')) {
          assert.equal(options.method, 'GET');
          starts++;
        }
        else assert.equal(url.pathname, '/api/instance');
        data = { status: starts ? 3 : 0 };
      }
      return Response.json({ status: 200, data });
    });
  const game = { id: 'order-id', slug: 'game', port: 25566 };
  assert.ok(service.enabled);
  await service.provision(game);
  await service.provision(game);
  assert.equal(creates, 1);
  assert.equal(starts, 1);
  assert.equal(config.docker.memory, 1024);
  assert.ok(config.docker.env.includes('MAX_MEMORY=512M'));
  assert.ok(config.docker.env.includes('MAX_PLAYERS=4'));
  assert.ok(config.docker.env.includes('TYPE=PAPER'));
  assert.deepEqual(config.docker.ports, ['25566:25565/tcp']);
  assert.equal(config.docker.workingDir, '/data');
  assert.deepEqual(config.docker.extraVolumes, []);
});

test('repairs only the legacy duplicate /data mount before retrying start', async () => {
  const game = { id: 'order-id', slug: 'game', port: 25566 };
  let config = { nickname: 'funmov-game-order-id', docker: { workingDir: '/data',
    extraVolumes: ['/srv/funmov-worlds/order-id|/data', '/srv/backup|/backup'] } };
  let attempts = 0;
  const manager = createMcsManager({ MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon' }, async (url, options) => {
    let data;
    if (url.pathname.endsWith('remote_service_instances')) data = { data: [{ config, instanceUuid: 'instance' }] };
    else if (options.method === 'PUT') config = JSON.parse(options.body);
    else if (url.pathname === '/api/instance') data = { status: 0, config };
    else if (++attempts === 1) return Response.json({ status: 500, data: 'Duplicate mount point: /data' }, { status: 500 });
    return Response.json({ status: 200, data });
  });
  await manager.start(game, '1.21.11');
  assert.equal(attempts, 2);
  assert.deepEqual(config.docker.extraVolumes, ['/srv/backup|/backup']);
});
