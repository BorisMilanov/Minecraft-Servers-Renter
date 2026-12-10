// Server types a user picks when creating a server. Keep client/src/serverKinds.ts in sync.
//
// `plugins` are Modrinth project slugs. itzg/minecraft-server downloads them on
// every start (MODRINTH_PROJECTS) and picks the build that matches TYPE=PAPER and
// the server's Minecraft version. The trailing "?" makes a plugin optional: when
// Modrinth has no build for that version, it is skipped with a warning instead of
// stopping the server, and it is installed on a later start once a build exists.
//
// Servers run the latest Minecraft (paper.js). Checked 2026-12-10:
//   26.3: lifestealz 2.21.1, luckperms v5.5.71, chunky 1.5.66 available; essentialsx only up to 26.1.2
//   26.4 (released 2026-12-08): none of the four have a build yet, so Lifesteal
//   servers start without them and get them on a restart once they are released.
// spark is not listed: Paper already ships it (the /spark command).
export const serverKinds = {
  survival: { plugins: [] },
  lifesteal: { plugins: ['lifestealz?', 'luckperms?', 'chunky?', 'essentialsx?'] },
};

/** Extra Docker env entries for a server type. */
export function kindEnv(kind) {
  const plugins = serverKinds[kind]?.plugins ?? [];
  return plugins.length ? [`MODRINTH_PROJECTS=${plugins.join(',')}`] : [];
}
