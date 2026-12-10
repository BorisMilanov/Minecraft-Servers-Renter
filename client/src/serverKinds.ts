// Mirrors server/src/serverKinds.js. Names and descriptions are Bulgarian keys for t().
export type ServerKind = 'survival' | 'lifesteal';

export const serverKinds: Record<ServerKind, { name: string; description: string; plugins: string[] }> = {
  survival: {
    name: 'Оцеляване',
    description: 'Чист Paper сървър без плъгини. Ти избираш какво да добавиш.',
    plugins: [],
  },
  lifesteal: {
    name: 'Lifesteal',
    description: 'Губиш сърце при смърт и печелиш сърце за всяко убийство.',
    plugins: ['LifeStealZ', 'LuckPerms', 'Chunky', 'EssentialsX'],
  },
};

export const kindIds = Object.keys(serverKinds) as ServerKind[];

export function kindFor(id: string | undefined) {
  return serverKinds[id as ServerKind] ?? serverKinds.survival;
}
