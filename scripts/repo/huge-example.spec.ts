import { describe, expect, it } from 'vitest';
import { git } from '../lib/run.ts';

describe('the huge example', () => {
	it('is gitignored and not committed: npm run examples writes it', () => {
		const file = 'packages/examples/src/fixtures/huge-table.json';
		expect(git('check-ignore', file)).toBe(file);
		expect(git('ls-files', file)).toBe('');
	});
});
