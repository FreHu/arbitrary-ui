import { describe, expect, it } from 'vitest';
import { inTheirOrder } from './file-order';

/** Orders the names as two files' are, and lists them. */
function ordered(names: string[], byNames: boolean) {
	const files = names.map((name) => ({ name }));
	inTheirOrder(files, { byNames, base: true });
	return files.map((f) => f.name);
}

/**
 * Pairs of names, the one to come first first. `word`: a version word says so, whatever order they are
 * given in. `name`: only their names do, so an order picked stays.
 */
const PAIRS: [string, string, 'word' | 'name'][] = [
	['notes.old.md', 'notes.md', 'word'],
	['config.old.json', 'config.json', 'word'],
	['report.csv', 'report.new.csv', 'word'],
	['customers.csv', 'new-customers.csv', 'word'],
	['main.ts', 'main (updated).ts', 'word'],
	['orig_settings.yaml', 'settings.yaml', 'word'],
	['old house.md', 'old house.new.md', 'word'],
	['old-town-before.md', 'old-town-after.md', 'word'],
	['new-york.old.json', 'new-york.json', 'word'],
	['previous.json', 'current.json', 'word'],
	['report-original.csv', 'report-modified.csv', 'word'],
	['terms.bak.md', 'terms.md', 'word'],
	['terms backup.md', 'terms.md', 'word'],
	['notes.md.bak', 'notes.md', 'word'],
	['before/terms.md', 'after/terms.md', 'word'],
	['contract.md', 'contract-v2.md', 'name'],
	['contract.md', 'contract copy.md', 'name'],
	['contract.md', 'contract (1).md', 'name'],
	['contract.md', 'contract-final.md', 'name'],
	['contract-v2.md', 'contract-v10.md', 'name'],
	['report.csv', 'report.json', 'name'],
	['garden.md', 'old house.md', 'name']
];

describe('the order of two files compared', () => {
	it.each(PAIRS)('%s, then %s (by %s)', (first, second, by) => {
		for (const given of [
			[first, second],
			[second, first]
		]) {
			expect(ordered(given, true)).toEqual([first, second]);
			expect(ordered(given, false)).toEqual(
				by === 'word' ? [first, second] : given
			);
		}
	});
});
