import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createMcsManager } from './mcsmanager.js';
import { gamePlan } from './plans.js';
import { kindEnv } from './serverKinds.js';
import { MINECRAFT_VERSION, versionEnv } from './paper.js';

const docker = promisify(execFile);
const reserved = new Set(['www', 'play', 'api', 'admin', 'panel', 'mail', 'node', 'mc-node', 'hosting', 'status']);
const DEFAULT_DOMAIN = 'funmov.uk';
export function validSlug(slug, target, domain = DEFAULT_DOMAIN) {
  return /^[a-z0-9][a-z0-9-]{1,22}[a-z0-9]$/.test(slug)
    && !reserved.has(slug) && `${slug}.${domain}` !== target;
}

export function minecraft(env, run = docker, request = fetch) {
  // Player addresses are <server name>.<GAME_DOMAIN>, e.g. game.funmov.uk or game.mc.example.com.
  const domain = (env.GAME_DOMAIN || DEFAULT_DOMAIN).toLowerCase().replace(/^\.+|\.+$/g, '');
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) throw new Error('Invalid GAME_DOMAIN.');
  const target = (env.GAME_DNS_TARGET || `mc-node.${domain}`).toLowerCase().replace(/\.$/, '');
  const version = MINECRAFT_VERSION; // 'LATEST', see paper.js
  const host = env.GAME_HOST || '192.168.0.160';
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

  async function cf(path, { method = 'GET', body } = {}) {
    const response = await request(`https://api.cloudflare.com/client/v4/zones/${env.CF_ZONE_ID}/dns_records${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.CF_DNS_TOKEN}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(`Cloudflare HTTP ${response.status}`);
    return payload.result;
  }

  // SRV record that lets players type just <slug>.<domain> in Minecraft Java.
  const srvName = (slug) => `_minecraft._tcp.${slug}.${domain}`;
  // Marks records this app created, so only those are ever changed or deleted.
  const srvComment = (id) => `FunMov ${id}`;
  const findSrv = (slug) => cf(`?type=SRV&name=${encodeURIComponent(srvName(slug))}`);

  async function createSubdomain({ id, slug, port }) {
    const records = await findSrv(slug);
    if (records.length) {
      const [record] = records;
      if (records.length === 1 && record.comment === srvComment(id) && record.data?.port === port
        && record.data?.target?.replace(/\.$/, '') === target) return;
      throw new Error('Minecraft SRV record already exists');
    }
    await cf('', { method: 'POST', body: { type: 'SRV', name: srvName(slug), ttl: 1, comment: srvComment(id),
      data: { port, target, priority: 0, weight: 0 } } });
  }

  async function deleteSubdomain({ id, slug }) {
    for (const record of await findSrv(slug)) {
      if (record.comment === srvComment(id)) await cf(`/${record.id}`, { method: 'DELETE' });
    }
  }

  async function removeServer(game) {
    if ((game.provider || provider) === 'mcsmanager') return manager.remove(game);
    const name = `funmov-${game.id}`;
      const { stdout } = await command(['container', 'ls', '-a', '--filter', `name=^${name}$`, '--format', '{{.Names}}']);
      if (stdout.trim()) {
        const owner = await command(['inspect', '--format', '{{index .Config.Labels "funmov.game"}}', name]);
        if (owner.stdout.trim() !== game.id) throw new Error('Container ownership mismatch.');
        await command(['container', 'rm', '--force', name], 90000);
      }
      const volumes = await command(['volume', 'ls', '--filter', `name=^${name}$`, '--format', '{{.Name}}']);
      if (volumes.stdout.trim() === name) await command(['volume', 'rm', name]);
  }

  return {
    enabled, target, domain, version, provider,
    async remove(game) {
      await removeServer(game);
      // After the server is gone, so a failed DNS delete is simply retried.
      if (dns) await deleteSubdomain(game);
    },
    canManageWhitelist: (game) => game.provider === 'mcsmanager' && manager.configured,
    // Player counts come from MCSManager's ping; Docker-only servers report none.
    status: (game) => ((game.provider || provider) === 'mcsmanager' && manager.configured ? manager.status(game) : null),
    whitelist: (game, action, player) => manager.whitelist(game, action, player),
    whitelistNames: (game) => manager.whitelistNames(game),
    async stop(game) {
      if ((game.provider || provider) === 'mcsmanager') return manager.stop(game);
      const name = `funmov-${game.id}`;
      const { stdout } = await command(['inspect', '--format', '{{index .Config.Labels "funmov.game"}}', name]);
      if (stdout.trim() !== game.id) throw new Error('Docker container ownership mismatch');
      await command(['container', 'stop', '--time', '60', name], 90000);
    },
    address: ({ slug, port }) => dns ? `${slug}.${domain}` : `${host}:${port}`,
    async provision(game) {
      const { id, slug, port } = game;
      const plan = gamePlan(game);
      if ((game.provider || provider) === 'mcsmanager') {
        await manager.start(game, version);
      } else {
        if (process.platform !== 'linux' && run === docker) throw new Error('Run Docker provisioning on the Debian Docker host.');
        const name = `funmov-${id}`;
        const { stdout } = await command(['container', 'ls', '-a', '--filter', `name=^${name}$`, '--format', '{{.Names}}']);
        if (!stdout.trim()) {
          await command([
            'container', 'create', '--name', name, '--label', `funmov.game=${id}`,
            '--restart', 'unless-stopped', '--memory', `${plan.ram * 1024}m`, '--memory-swap', `${plan.ram * 1024}m`,
            '--cpus', '1.5', '--pids-limit', '256', '--security-opt', 'no-new-privileges',
            '--log-driver', 'local', '--publish', `${host}:${port}:25565/tcp`,
            '--mount', `type=volume,source=${name},target=/data`,
            '--env', 'EULA=TRUE', '--env', 'TYPE=PAPER', ...versionEnv(version).flatMap((entry) => ['--env', entry]),
            '--env', 'INIT_MEMORY=512M', '--env', `MAX_MEMORY=${plan.ram * 1024 - 512}M`, '--env', `MAX_PLAYERS=${plan.players}`,
            '--env', 'VIEW_DISTANCE=6', '--env', 'SIMULATION_DISTANCE=4', '--env', 'ONLINE_MODE=TRUE',
            '--env', 'ENABLE_RCON=FALSE', ...kindEnv(game.kind).flatMap((entry) => ['--env', entry]),
            'itzg/minecraft-server:java25',
          ], 180000);
        }
        const state = await command(['inspect', '--format', '{{index .Config.Labels "funmov.game"}} {{.State.Running}}', name]);
        const [owner, running] = state.stdout.trim().split(' ');
        if (owner !== id) throw new Error('Docker container ownership mismatch');
        if (running !== 'true') await command(['container', 'start', name]);
      }
      if (dns) await createSubdomain(game);
    },
  };
}
