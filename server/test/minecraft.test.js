import assert from 'node:assert/strict';
import test from 'node:test';
import { minecraft, validSlug } from '../src/minecraft.js';

test('provisions one Docker container and one SRV record across retries', async () => {
  const args = [];
  let created = false;
  let started = false;
  let record;
  const service = minecraft({ MINECRAFT_ENABLED: 'true', MINECRAFT_PROVIDER: 'docker', GAME_ADDRESS_MODE: 'domain', CF_ZONE_ID: 'zone', CF_DNS_TOKEN: 'token' },
    async (bin, command) => {
      assert.equal(bin, 'docker');
      args.push(command);
      if (command.includes('create')) created = true;
      if (command.includes('start')) started = true;
      if (command.includes('ls')) return { stdout: created ? 'funmov-test-id\n' : '' };
      if (command.includes('inspect')) return { stdout: `test-id ${started}\n` };
      return { stdout: '' };
    },
    async (_url, options) => {
      if (options.method === 'POST') {
        assert.equal(record, undefined);
        record = JSON.parse(options.body);
      }
      return Response.json({ success: true, result: record ? [record] : [] });
    });
  const game = { id: 'test-id', slug: 'game', port: 25566 };
  await service.provision(game);
  await service.provision(game);
  assert.equal(args.filter((command) => command.includes('create')).length, 1);
  assert.ok(args.some((command) => command.includes('create') && command.includes('VERSION=26.3')));
  assert.equal(minecraft({ MINECRAFT_VERSION: '1.21.11' }).version, '26.3');
  assert.ok(args.some((command) => command.includes('create') && command.includes('TYPE=PAPER')));
  assert.equal(args.filter((command) => command.includes('start')).length, 1);
  assert.ok(args.some((command) => command.includes('192.168.0.160:25566:25565/tcp')));
  assert.equal(record.name, '_minecraft._tcp.game.funmov.uk');
  assert.equal(record.data.port, game.port);
  assert.equal(service.address(game), 'game.funmov.uk');
  assert.equal(minecraft({}).address(game), '192.168.0.160:25566');
  assert.equal(minecraft({ CF_ZONE_ID: 'zone', CF_DNS_TOKEN: 'token' }).address(game), '192.168.0.160:25566');
  assert.ok(validSlug('game'));
  assert.equal(validSlug('mc-node'), false);
});
