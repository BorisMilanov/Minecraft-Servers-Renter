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
  assert.ok(args.some((command) => command.includes('create') && command.includes('VERSION=LATEST')
    && command.includes('PAPER_CHANNEL=experimental')));
  assert.equal(minecraft({ MINECRAFT_VERSION: '1.21.11' }).version, 'LATEST');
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

test('creates the subdomain on a custom GAME_DOMAIN and deletes only its own SRV record', async () => {
  const records = [];
  const calls = [];
  const service = minecraft({
    MINECRAFT_ENABLED: 'true', MINECRAFT_PROVIDER: 'docker', GAME_ADDRESS_MODE: 'domain',
    GAME_DOMAIN: 'mc.example.com', CF_ZONE_ID: 'zone', CF_DNS_TOKEN: 'token',
  }, async (_bin, command) => {
    if (command.includes('ls')) return { stdout: '' };
    if (command.includes('inspect')) return { stdout: 'game-id true\n' };
    return { stdout: '' };
  }, async (url, options) => {
    calls.push(`${options.method} ${url.split('/dns_records')[1]}`);
    if (options.method === 'POST') records.push({ id: 'ours', ...JSON.parse(options.body) });
    if (options.method === 'DELETE') records.splice(records.findIndex((r) => url.endsWith(`/${r.id}`)), 1);
    const name = new URL(url).searchParams.get('name');
    return Response.json({ success: true, result: options.method === 'GET' ? records.filter((r) => r.name === name) : {} });
  });
  const game = { id: 'game-id', slug: 'game', port: 25567 };

  assert.equal(service.target, 'mc-node.mc.example.com');
  await service.provision(game);
  const ours = records.find((r) => r.id === 'ours');
  assert.equal(ours.name, '_minecraft._tcp.game.mc.example.com');
  assert.deepEqual(ours.data, { port: 25567, target: 'mc-node.mc.example.com', priority: 0, weight: 0 });
  assert.equal(service.address(game), 'game.mc.example.com');

  // A record someone added by hand under the same name must survive deletion.
  records.push({ id: 'other', name: '_minecraft._tcp.game.mc.example.com', comment: 'manual record' });
  await service.remove(game);
  assert.ok(calls.includes('DELETE /ours'));
  assert.deepEqual(records.map((r) => r.id), ['other']);
  assert.equal(validSlug('mc-node', service.target, service.domain), false);
  assert.throws(() => minecraft({ GAME_DOMAIN: 'not a domain' }), /GAME_DOMAIN/);
});
