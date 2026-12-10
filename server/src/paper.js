// Which Minecraft version servers run. Used by MCSManager and Docker servers.
//
// LATEST: itzg/minecraft-server downloads the newest Minecraft release and the
// newest Paper build for it on every start, so servers update themselves. World
// files upgrade on the first start of a new version and cannot go back.
//
// PAPER_CHANNEL=experimental also accepts alpha/beta Paper builds. Without it a
// release that Paper has no stable build for yet (e.g. 26.4 on 2026-12-10) fails
// with "No build found for version ... with channel 'default'". Once Paper marks
// the version stable, the newest build is the stable one.
export const MINECRAFT_VERSION = 'LATEST';

const versionVars = /^(VERSION|PAPER_CHANNEL)=/;

/** Docker env entries that pick the Minecraft version and Paper build channel. */
export function versionEnv(version = MINECRAFT_VERSION) {
  return [`VERSION=${version}`, 'PAPER_CHANNEL=experimental'];
}

/**
 * The env of an existing server with its version entries replaced, or null when
 * it already matches. Servers created on an older pinned version (e.g. 26.3) move
 * to the current one the next time the site starts them.
 */
export function withVersion(env, version = MINECRAFT_VERSION) {
  if (!Array.isArray(env)) return null;
  const wanted = versionEnv(version);
  const current = env.filter((entry) => versionVars.test(entry));
  if (current.length === wanted.length && wanted.every((entry) => current.includes(entry))) return null;
  return [...env.filter((entry) => !versionVars.test(entry)), ...wanted];
}
