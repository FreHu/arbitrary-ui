import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe("the export page's bundle", () => {
	it('is gitignored: npm run build:export writes it', () => {
		const file = '../../static/export/export.js';
		const ignored = execFileSync('git', ['check-ignore', file], {
			cwd: import.meta.dirname,
			encoding: 'utf8'
		});
		expect(ignored.trim()).toBe(file);
	});
});
