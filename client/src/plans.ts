export type Plan = { ram: number; players: number; cents: number; slots: number };
export type PlanId = 'free' | 'paper3' | 'paper5' | 'paper7';
export type BlockKind = 'grass' | 'copper' | 'amethyst' | 'diamond';

// Mirrors server/src/plans.js. The home page is public and /api/servers needs a
// session, so this catalog is shown until the API returns the live plans.
export const planCatalog: Record<PlanId, Plan> = {
  free: { ram: 1.5, players: 8, cents: 0, slots: 2 },
  paper3: { ram: 3, players: 10, cents: 350, slots: 3 },
  paper5: { ram: 5, players: 20, cents: 550, slots: 1 },
  paper7: { ram: 7, players: 30, cents: 750, slots: 1 },
};

export const planIds = Object.keys(planCatalog) as PlanId[];

export const planLook: Record<string, { block: BlockKind; name: string }> = {
  free: { block: 'grass', name: 'Трева' },
  paper3: { block: 'copper', name: 'Мед' },
  paper5: { block: 'amethyst', name: 'Аметист' },
  paper7: { block: 'diamond', name: 'Диамант' },
};

export function lookFor(id: string) {
  return planLook[id] ?? planLook.free;
}

export function euros(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}
