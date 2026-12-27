import { expect } from 'vitest';

/**
 * Tells whether timing budgets are checked: everywhere but CI (`VITE_CI`, set from `CI` in
 * vitest.config.ts). A shared runner stalls at random, and unevenly between two runs, so a budget
 * there fails on the runner, not on the code: a time in milliseconds and a ratio of two times alike.
 * `npm run release` runs the specs that import this file on the maintainer's machine, which is where the
 * budgets hold.
 */
export const budgetsChecked = !import.meta.env.VITE_CI;

/**
 * Checks that a timing figure (milliseconds, or a ratio of two times) stays under `budget`, where
 * budgets are checked (budgetsChecked); elsewhere it checks nothing. A test that checks nothing else
 * runs its input once there, unmeasured, and expects it not to throw: a crash still fails.
 */
export function expectWithin(figure: number, budget: number, label?: string) {
	if (budgetsChecked) expect(figure, label).toBeLessThan(budget);
}
