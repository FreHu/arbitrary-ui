import { globSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (pattern: string) =>
	globSync(pattern, {
		cwd: import.meta.dirname,
		exclude: (f) => /\.spec\.ts$/.test(f)
	})
		.map((f) => f.replaceAll('\\', '/'))
		.sort();

describe('core', () => {
	it('has no components', () => {
		expect(src('**/*.svelte')).toEqual([]);
	});
	it('is plain TypeScript apart from two runes modules', () => {
		expect(src('**/*.svelte.ts')).toEqual([
			'i18n/language.svelte.ts',
			'input/debounced.svelte.ts'
		]);
	});
});
