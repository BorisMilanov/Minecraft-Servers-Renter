export type Plan = { ram: number; players: number; cents: number };
export type PlanId = 'free' | 'paper2' | 'paper4' | 'paper8';
export type BlockKind = 'grass' | 'copper' | 'amethyst' | 'diamond';

// Mirrors server/src/plans.js. The home page is public and /api/servers needs a
// session, so this catalog is shown until the API returns the live plans.
export const planCatalog: Record<PlanId, Plan> = {
  free: { ram: 1.5, players: 8, cents: 0 },
  paper2: { ram: 2, players: 8, cents: 200 },
  paper4: { ram: 4, players: 16, cents: 420 },
  paper8: { ram: 8, players: 32, cents: 1000 },
};

export const planIds = Object.keys(planCatalog) as PlanId[];

export const planLook: Record<string, { block: BlockKind; name: string }> = {
  free: { block: 'grass', name: 'Трева' },
  paper2: { block: 'copper', name: 'Мед' },
  paper4: { block: 'amethyst', name: 'Аметист' },
  paper8: { block: 'diamond', name: 'Диамант' },
};

export function lookFor(id: string) {
  return planLook[id] ?? planLook.free;
}

export function euros(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}
