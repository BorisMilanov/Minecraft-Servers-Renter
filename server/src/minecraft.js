import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createMcsManager } from './mcsmanager.js';

const docker = promisify(execFile);
const reserved = new Set(['www', 'play', 'api', 'admin', 'panel', 'mail', 'node', 'mc-node', 'hosting', 'status']);
export function validSlug(slug, target) {
  return /^[a-z0-9][a-z0-9-]{1,22}[a-z0-9]$/.test(slug)
    && !reserved.has(slug) && `${slug}.funmov.uk` !== target;
}

export function minecraft(env, run = docker, request = fetch) {
  const target = (env.GAME_DNS_TARGET || 'mc-node.funmov.uk').toLowerCase().replace(/\.$/, '');
  const version = env.MINECRAFT_VERSION || '1.21.11';
  const host = env.GAME_HOST || '192.168.0.140';
  const addressMode = env.GAME_ADDRESS_MODE || 'ip';
  if (!['ip', 'domain'].includes(addressMode)) throw new Error('Invalid GAME_ADDRESS_MODE.');
  const dns = addressMode === 'domain';
  if (dns && !(env.CF_ZONE_ID && env.CF_DNS_TOKEN)) throw new Error('Set both Cloudflare DNS credentials.');
  const provider = env.MINECRAFT_PROVIDER || 'mcsmanager';
  if (!['mcsmanager', 'docker'].includes(provider)) throw new Error('Invalid MINECRAFT_PROVIDER.');
  const manager = createMcsManager(env, request);
  const enabled = env.MINECRAFT_ENABLED === 'true' && (provider !== 'mcsmanager' || manager.configured);

  function command(args, timeout = 15000) {
    return run('docker', args, { timeout, maxBuffer: 128 * 1024, windowsHide: true });
  }

  async function cf(query, record) {
    const response = await request(`https://api.cloudflare.com/client/v4/zones/${env.CF_ZONE_ID}/dns_records${query}`, {
      method: record ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${env.CF_DNS_TOKEN}`, 'Content-Type': 'application/json' },
      body: record && JSON.stringify(record),
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(`Cloudflare HTTP ${response.status}`);
    return payload.result;
  }

  return {
    enabled, target, version, provider,
    address: ({ slug, port }) => dns ? `${slug}.funmov.uk` : `${host}:${port}`,
    async provision(game) {
      const { id, slug, port } = game;
      if ((game.provider || provider) === 'mcsmanager') {
        await manager.start(game, version);
      } else {
        if (process.platform !== 'linux' && run === docker) throw new Error('Run Docker provisioning on the Debian Docker host.');
        const name = `funmov-${id}`;
        const { stdout } = await command(['container', 'ls', '-a', '--filter', `name=^${name}$`, '--format', '{{.Names}}']);
        if (!stdout.trim()) {
          await command([
            'container', 'create', '--name', name, '--label', `funmov.game=${id}`,
            '--restart', 'unless-stopped', '--memory', '2g', '--memory-swap', '2g',
            '--cpus', '1.5', '--pids-limit', '256', '--security-opt', 'no-new-privileges',
            '--log-driver', 'local', '--publish', `${host}:${port}:25565/tcp`,
            '--mount', `type=volume,source=${name},target=/data`,
            '--env', 'EULA=TRUE', '--env', 'TYPE=VANILLA', '--env', `VERSION=${version}`,
            '--env', 'INIT_MEMORY=512M', '--env', 'MAX_MEMORY=1536M', '--env', 'MAX_PLAYERS=8',
            '--env', 'VIEW_DISTANCE=6', '--env', 'SIMULATION_DISTANCE=4', '--env', 'ONLINE_MODE=TRUE',
            '--env', 'ENABLE_RCON=FALSE', 'itzg/minecraft-server:java21',
          ], 180000);
        }
        const state = await command(['inspect', '--format', '{{index .Config.Labels "funmov.game"}} {{.State.Running}}', name]);
        const [owner, running] = state.stdout.trim().split(' ');
        if (owner !== id) throw new Error('Docker container ownership mismatch');
        if (running !== 'true') await command(['container', 'start', name]);
      }
      if (!dns) return;
      const recordName = `_minecraft._tcp.${slug}.funmov.uk`;
      const comment = `FunMov ${id}`;
      const records = await cf(`?type=SRV&name=${encodeURIComponent(recordName)}`);
      if (records.length) {
        const [record] = records;
        if (records.length === 1 && record.comment === comment && record.data?.port === port
          && record.data?.target?.replace(/\.$/, '') === target) return;
        throw new Error('Minecraft SRV record already exists');
      }
      await cf('', { type: 'SRV', name: recordName, ttl: 1, comment,
        data: { port, target, priority: 0, weight: 0 } });
    },
  };
}
