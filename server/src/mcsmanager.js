import { setTimeout as delay } from 'node:timers/promises';
import { gamePlan } from './plans.js';
import { kindEnv } from './serverKinds.js';
import { versionEnv, withVersion } from './paper.js';

export function createMcsManager(env, request, stopPoll = 2000) {
  const base = env.MCSM_URL || 'http://127.0.0.1:23333';
  const configured = Boolean(env.MCSM_API_KEY && env.MCSM_DAEMON_ID);

  async function api(path, query, body, method = body ? 'POST' : 'GET') {
    const url = new URL(path, base);
    url.search = new URLSearchParams({ apikey: env.MCSM_API_KEY, daemonId: env.MCSM_DAEMON_ID, ...query });
    let response;
    try {
      response = await request(url, {
        method, redirect: 'error',
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json; charset=utf-8' },
        body: body && JSON.stringify(body), signal: AbortSignal.timeout(120000),
      });
    } catch (error) {
      // Do not expose the request URL or its API key in logs.
      throw new Error(`MCSManager ${path}: ${error.name}`);
    }
    const result = await response.json().catch(() => null);
    if (response.ok && result?.status === 200) return result.data;
    const detail = [result?.data, result?.data?.message, result?.message].find((value) => typeof value === 'string');
    const safeDetail = detail?.replaceAll(env.MCSM_API_KEY, '[redacted]')
      .replace(/([?&]apikey=)[^\s&]+/gi, '$1[redacted]').replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 400);
    throw new Error(`MCSManager ${path}: HTTP ${response.status}, API ${Number(result?.status) || 'error'}${safeDetail ? ` — ${safeDetail}` : ''}`);
  }

  async function instanceQuery({ id, slug }) {
      const nickname = `funmov-${slug}-${id}`;
      const list = await api('/api/service/remote_service_instances', {
        page: '1', page_size: '50', instance_name: nickname, status: '',
      });
      const matches = list.data.filter((instance) => instance.config?.nickname === nickname);
      if (matches.length !== 1 || !matches[0].instanceUuid) throw new Error('Instance lookup failed.');
      return { uuid: matches[0].instanceUuid };
  }

  async function whitelistNames(query) {
    const contents = await api('/api/files/', query, { target: '/whitelist.json' }, 'PUT');
    return JSON.parse(contents).map(({ name }) => name).filter((name) => typeof name === 'string');
  }

  return {
    configured,
    async remove(game) {
      const nickname = `funmov-${game.slug}-${game.id}`;
      const list = await api('/api/service/remote_service_instances', {
        page: '1', page_size: '50', instance_name: nickname, status: '',
      });
      const matches = list.data.filter((item) => item.config?.nickname === nickname);
      if (!matches.length) return;
      if (matches.length !== 1) throw new Error('Ambiguous instance.');
      const query = { uuid: matches[0].instanceUuid };
      // Stop the server and wait for it (stopTimeout is 60 s), so one click deletes it.
      let detail = await api('/api/instance', query);
      if (detail.status !== 0) {
        if (detail.status !== 1) await api('/api/protected_instance/stop', query);
        for (let waited = 0; detail.status !== 0 && waited < 75000; waited += stopPoll) {
          await delay(stopPoll);
          detail = await api('/api/instance', query);
        }
        if (detail.status !== 0) throw new Error('Server is stopping. Retry deletion shortly.');
      }
      await api('/api/instance', {}, { uuids: [query.uuid], deleteFile: true }, 'DELETE');
    },
    /** Online state and player count from MCSManager's Minecraft ping. */
    async status(game) {
      const detail = await api('/api/instance', await instanceQuery(game));
      const count = (value) => (Number.isInteger(Number(value)) && Number(value) >= 0 ? Number(value) : null);
      return {
        online: detail.status === 3 && detail.info?.mcPingOnline !== false,
        players: count(detail.info?.currentPlayers),
        maxPlayers: count(detail.info?.maxPlayers),
      };
    },
    async stop(game) {
      const query = await instanceQuery(game);
      const detail = await api('/api/instance', query);
      if (detail.status !== 0) await api('/api/protected_instance/stop', query);
    },
    async whitelistNames(game) {
      return whitelistNames(await instanceQuery(game));
    },
    async whitelist(game, action, player) {
      const query = await instanceQuery(game);
      const edit = action === 'add' || action === 'remove';
      const command = edit ? `whitelist ${action} ${player}` : `whitelist ${action}`;
      const sent = await api('/api/protected_instance/command', { ...query, command });
      if (sent === false) throw new Error('Instance did not accept the command.');
      if (!edit) return true;

      for (let attempt = 0; attempt < 5; attempt++) {
        await delay(500);
        const names = await whitelistNames(query);
        const listed = names.some((name) => name.toLowerCase() === player.toLowerCase());
        if (listed === (action === 'add')) return true;
      }
      return false;
    },
    async start(game, version) {
      const { id, slug, port, kind = 'survival' } = game;
      const plan = gamePlan(game);
      if (!configured) throw new Error('Set MCSM_API_KEY and MCSM_DAEMON_ID.');
      const nickname = `funmov-${slug}-${id}`;
      const list = await api('/api/service/remote_service_instances', {
        page: '1', page_size: '50', instance_name: nickname, status: '',
      });
      const matches = list.data.filter((instance) => instance.config?.nickname === nickname);
      if (matches.length > 1) throw new Error('Multiple MCSManager instances match this order.');
      const instance = matches[0] ?? await api('/api/instance', {}, {
        nickname, cwd: '', type: 'minecraft/java', processType: 'docker', basePort: port,
        startCommand: '/start', stopCommand: 'stop', stopTimeout: 60,
        terminalOption: { pty: true, haveColor: true },
        eventTask: { autoStart: true },
        pingConfig: { ip: '127.0.0.1', port, type: 1 },
        docker: {
          image: 'itzg/minecraft-server:java25',
          containerName: `funmov-${id}`,
          workingDir: '/data', changeWorkdir: true, networkMode: 'bridge',
          memory: plan.ram * 1024, memorySwap: plan.ram * 1024, cpuUsage: 100, privileged: false,
          ports: [`${port}:25565/tcp`],
          // MCSManager mounts the instance workspace at docker.workingDir.
          extraVolumes: [],
          env: ['TYPE=PAPER', ...versionEnv(version), 'EULA=TRUE', 'ONLINE_MODE=TRUE',
            'ENABLE_RCON=FALSE', 'INIT_MEMORY=512M', `MAX_MEMORY=${plan.ram * 1024 - 512}M`, `MAX_PLAYERS=${plan.players}`,
            'VIEW_DISTANCE=6', 'SIMULATION_DISTANCE=4', ...kindEnv(kind)],
        },
      });
      if (!instance?.instanceUuid) throw new Error('MCSManager did not return an instance UUID.');
      const query = { uuid: instance.instanceUuid };
      const detail = await api('/api/instance', query);
      if ([2, 3].includes(detail.status)) return;
      if (detail.status !== 0) throw new Error('MCSManager instance is busy.');
      // Servers created on an older version follow the current one (see paper.js).
      let config = detail.config;
      const updatedEnv = config?.docker && withVersion(config.docker.env, version);
      if (updatedEnv) {
        config = { ...config, docker: { ...config.docker, env: updatedEnv } };
        await api('/api/instance', query, config, 'PUT');
      }
      try {
        await api('/api/protected_instance/open', query);
      } catch (error) {
        const docker = config?.docker;
        const legacyRoot = (env.MCSM_GAME_DATA_ROOT || '/srv/funmov-worlds').replace(/\/+$/, '');
        const legacyMount = `${legacyRoot}/${id}|/data`;
        if (!/duplicate mount point.*\/data\b/i.test(error.message) ||
            docker?.workingDir !== '/data' || !docker.extraVolumes?.includes(legacyMount)) throw error;
        await api('/api/instance', query, {
          ...config,
          docker: { ...docker, extraVolumes: docker.extraVolumes.filter((mount) => mount !== legacyMount) },
        }, 'PUT');
        await api('/api/protected_instance/open', query);
      }
    },
  };
}
