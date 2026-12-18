import { expect } from 'vitest';

/**
 * Tells whether wall-clock budgets are checked: everywhere but CI (`VITE_CI`, set from `CI` in
 * vitest.config.ts). A shared runner stalls for tens of milliseconds at random, so a budget there
 * fails on the runner, not on the code. `npm run tag` runs the suite on the maintainer's machine
 * before every release, which is where the budgets hold.
 */
export const budgetsChecked = !import.meta.env.VITE_CI;

/** Checks that `ms` stays under `budget` milliseconds, where budgets are checked (budgetsChecked). */
export function expectWithin(ms: number, budget: number, label?: string) {
	if (budgetsChecked) expect(ms, label).toBeLessThan(budget);
}
