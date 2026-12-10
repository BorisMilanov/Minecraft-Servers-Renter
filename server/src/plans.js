// Prices are charged from here (billing.js builds the Stripe price from `cents`).
// `ram` is the container limit in GB; Java gets ram - 0.5 GB.
// `slots` is how many servers of this plan can exist at once. The defaults fill
// about 24 GB of the 29 GB host: 2 x 1.5 + 3 x 3 + 1 x 5 + 1 x 7 GB.
// Keep client/src/plans.ts in sync.
export const plans = {
  free: { ram: 1.5, players: 8, cents: 0, slots: 2 },
  paper3: { ram: 3, players: 10, cents: 350, slots: 3 },
  paper5: { ram: 5, players: 20, cents: 550, slots: 1 },
  paper7: { ram: 7, players: 30, cents: 750, slots: 1 },
};
