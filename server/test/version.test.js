import assert from 'node:assert/strict';
import test from 'node:test';
import { createMcsManager } from '../src/mcsmanager.js';
import { MINECRAFT_VERSION, versionEnv, withVersion } from '../src/paper.js';
import { fakeMcsManager } from './helpers.js';

const env = { MCSM_API_KEY: 'key', MCSM_DAEMON_ID: 'daemon' };

test('new servers always run the latest Minecraft, with alpha/beta Paper builds allowed', async () => {
  assert.equal(MINECRAFT_VERSION, 'LATEST');
  assert.deepEqual(versionEnv(), ['VERSION=LATEST', 'PAPER_CHANNEL=experimental']);

  const { state, request } = fakeMcsManager();
  await createMcsManager(env, request, 1).start({ id: 'id', slug: 'new', port: 25567, plan: 'free' }, MINECRAFT_VERSION);
  assert.ok(state.config.docker.env.includes('VERSION=LATEST'));
  assert.ok(state.config.docker.env.includes('PAPER_CHANNEL=experimental'));
  assert.equal(state.updates, 0, 'a new server needs no update');
});

test('a server created on 26.3 moves to the latest version on its next start', async () => {
  const { state, request } = fakeMcsManager();
  const manager = createMcsManager(env, request, 1);
  const game = { id: 'id', slug: 'old', port: 25567, plan: 'paper3' };
  await manager.start(game, '26.3'); // created back when the version was pinned
  assert.ok(state.config.docker.env.includes('VERSION=26.3'));

  state.status = 0; // stopped, e.g. suspended or after a crash
  await manager.start(game, MINECRAFT_VERSION);
  assert.equal(state.updates, 1);
  const versions = state.config.docker.env.filter((entry) => /^(VERSION|PAPER_CHANNEL)=/.test(entry));
  assert.deepEqual(versions, ['VERSION=LATEST', 'PAPER_CHANNEL=experimental']);
  assert.ok(state.config.docker.env.includes('TYPE=PAPER'), 'other settings are kept');
  assert.equal(state.status, 3, 'started after the update');

  state.status = 0;
  await manager.start(game, MINECRAFT_VERSION);
  assert.equal(state.updates, 1, 'no second update once it matches');
});

test('withVersion leaves matching servers alone', () => {
  assert.equal(withVersion(undefined), null);
  assert.equal(withVersion(['TYPE=PAPER', 'VERSION=LATEST', 'PAPER_CHANNEL=experimental']), null);
  assert.deepEqual(withVersion(['TYPE=PAPER', 'VERSION=26.3', 'EULA=TRUE']),
    ['TYPE=PAPER', 'EULA=TRUE', 'VERSION=LATEST', 'PAPER_CHANNEL=experimental']);
});
