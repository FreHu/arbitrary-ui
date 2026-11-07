import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { RUNTIME_FILES } from './runtime-files';

describe("the export page's bundle", () => {
	it('is gitignored: npm run build:export writes it', () => {
		const files = Object.values(RUNTIME_FILES).map(
			(f) => `../../static/export/${f}`
		);
		const ignored = execFileSync('git', ['check-ignore', ...files], {
			cwd: import.meta.dirname,
			encoding: 'utf8'
		});
		expect(ignored.trim().split('\n')).toEqual(files);
	});
});
