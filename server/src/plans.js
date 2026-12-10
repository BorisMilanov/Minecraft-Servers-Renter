// Plans that can be ordered. Prices are charged from here (billing.js builds the
// Stripe price from `cents`; a plan with cents 0 is free and needs no payment).
// `ram` is the container limit in GB; Java gets ram - 0.5 GB. `slots` is how many
// servers of the plan can exist at once: 3 x 1 + 3 x 3 + 1 x 6 GB = 18 GB of the 29 GB host.
// Keep client/src/plans.ts in sync.
export const plans = {
  free: { ram: 1, players: 4, cents: 0, slots: 3 }, // "Brick" (Тухла)
  paper3: { ram: 3, players: 10, cents: 350, slots: 3 },
  paper6: { ram: 6, players: 25, cents: 750, slots: 1 },
};

// No longer sold. Kept so servers bought on these plans keep their RAM, and
// their Stripe subscriptions still match the price, until their owners delete them.
export const retiredPlans = {
  paper5: { ram: 5, players: 20, cents: 550, slots: 0 }, // retired 2026-12-10
  paper7: { ram: 7, players: 30, cents: 750, slots: 0 }, // replaced by paper6 on 2026-12-10
};

/** Settings for a server's plan, including retired ones. */
export function planFor(id) {
  return plans[id] ?? retiredPlans[id] ?? plans.free;
}

/**
 * RAM, players and price of one server. Servers the admin creates (plan "custom")
 * carry their own RAM and player limit, are free, and take no public places.
 */
export function gamePlan(game) {
  if (game.ram) return { ram: game.ram, players: game.players ?? 20, cents: 0, slots: 0 };
  return planFor(game.plan);
}
