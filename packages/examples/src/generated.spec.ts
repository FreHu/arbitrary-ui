import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const git = (...args: string[]) =>
	execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' });

describe('the huge example', () => {
	it('is gitignored and not committed: npm run examples writes it', () => {
		const file = '01-tables/07-huge-table.json';
		expect(git('check-ignore', file).trim()).toBe(file);
		expect(git('ls-files', file)).toBe('');
	});
});
