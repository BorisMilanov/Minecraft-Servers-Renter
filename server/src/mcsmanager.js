export function createMcsManager(env, request) {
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

  return {
    configured,
    async start({ id, slug, port }, version) {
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
          image: 'itzg/minecraft-server:java21',
          containerName: `funmov-${id}`,
          workingDir: '/data', changeWorkdir: true, networkMode: 'bridge',
          memory: 2048, memorySwap: 2048, cpuUsage: 100, privileged: false,
          ports: [`${port}:25565/tcp`],
          // MCSManager mounts the instance workspace at docker.workingDir.
          extraVolumes: [],
          env: ['TYPE=VANILLA', `VERSION=${version}`, 'EULA=TRUE', 'ONLINE_MODE=TRUE',
            'ENABLE_RCON=FALSE', 'INIT_MEMORY=512M', 'MAX_MEMORY=1536M', 'MAX_PLAYERS=8',
            'VIEW_DISTANCE=6', 'SIMULATION_DISTANCE=4'],
        },
      });
      if (!instance?.instanceUuid) throw new Error('MCSManager did not return an instance UUID.');
      const query = { uuid: instance.instanceUuid };
      const detail = await api('/api/instance', query);
      if ([2, 3].includes(detail.status)) return;
      if (detail.status !== 0) throw new Error('MCSManager instance is busy.');
      try {
        await api('/api/protected_instance/open', query);
      } catch (error) {
        const docker = detail.config?.docker;
        const legacyRoot = (env.MCSM_GAME_DATA_ROOT || '/srv/funmov-worlds').replace(/\/+$/, '');
        const legacyMount = `${legacyRoot}/${id}|/data`;
        if (!/duplicate mount point.*\/data\b/i.test(error.message) ||
            docker?.workingDir !== '/data' || !docker.extraVolumes?.includes(legacyMount)) throw error;
        await api('/api/instance', query, {
          ...detail.config,
          docker: { ...docker, extraVolumes: docker.extraVolumes.filter((mount) => mount !== legacyMount) },
        }, 'PUT');
        await api('/api/protected_instance/open', query);
      }
    },
  };
}
