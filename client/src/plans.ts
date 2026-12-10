export type Plan = { ram: number; players: number; cents: number; slots: number };
export type PlanId = 'free' | 'paper3' | 'paper6';
export type BlockKind = 'grass' | 'brick' | 'copper' | 'amethyst' | 'diamond';

// Mirrors server/src/plans.js. The home page is public and /api/servers needs a
// session, so this catalog is shown until the API returns the live plans.
export const planCatalog: Record<PlanId, Plan> = {
  free: { ram: 1, players: 4, cents: 0, slots: 3 },
  paper3: { ram: 3, players: 10, cents: 350, slots: 3 },
  paper6: { ram: 6, players: 25, cents: 750, slots: 1 },
};

export const planIds = Object.keys(planCatalog) as PlanId[];

export const planLook: Record<string, { block: BlockKind; name: string }> = {
  free: { block: 'brick', name: 'Тухла' },
  paper3: { block: 'copper', name: 'Мед' },
  paper6: { block: 'diamond', name: 'Диамант' },
  // Servers the admin creates with their own RAM.
  custom: { block: 'amethyst', name: 'Админ' },
  // Retired plans: no longer sold, still shown for servers bought on them.
  paper5: { block: 'amethyst', name: 'Аметист' },
  paper7: { block: 'diamond', name: 'Диамант' },
};

export function lookFor(id: string) {
  return planLook[id] ?? planLook.free;
}

export function euros(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}
