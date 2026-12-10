export type Plan = { ram: number; players: number; cents: number; slots: number };
export type PlanId = 'paper3' | 'paper6';
export type BlockKind = 'grass' | 'copper' | 'amethyst' | 'diamond';

// Mirrors server/src/plans.js. The home page is public and /api/servers needs a
// session, so this catalog is shown until the API returns the live plans.
export const planCatalog: Record<PlanId, Plan> = {
  paper3: { ram: 3, players: 10, cents: 350, slots: 3 },
  paper6: { ram: 6, players: 25, cents: 750, slots: 1 },
};

export const planIds = Object.keys(planCatalog) as PlanId[];

export const planLook: Record<string, { block: BlockKind; name: string }> = {
  paper3: { block: 'copper', name: 'Мед' },
  paper6: { block: 'diamond', name: 'Диамант' },
  // Retired plans: no longer sold, still shown for servers bought on them.
  free: { block: 'grass', name: 'Трева' },
  paper5: { block: 'amethyst', name: 'Аметист' },
  paper7: { block: 'diamond', name: 'Диамант' },
};

export function lookFor(id: string) {
  return planLook[id] ?? planLook.free;
}

export function euros(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}
