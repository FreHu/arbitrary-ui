import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { blankSvelteModule } from '../blank-svelte-types.ts';

const TYPES =
	"declare module 'svelte' {\n\texport {};\n}\n\ndeclare module '*.svelte' {\n\tconst Comp: 1;\n\texport default Comp;\n}\n\nexport {};\n";

describe('blanking the module Svelte declares for any component', () => {
	it('leaves spaces in its place, every line where it was, and the rest alone', () => {
		const blanked = blankSvelteModule(TYPES)!;
		expect(blanked).toHaveLength(TYPES.length);
		expect(blanked).not.toContain('*.svelte');
		expect(blanked.split('\n')).toHaveLength(TYPES.split('\n').length);
		expect(blanked).toContain("declare module 'svelte' {");
	});

	it('changes nothing the second time', () => {
		const blanked = blankSvelteModule(TYPES)!;
		expect(blankSvelteModule(blanked)).toBe(blanked);
	});

	it('refuses types that never held it', () => {
		expect(blankSvelteModule("declare module 'svelte' {\n}\n")).toBeUndefined();
	});

	it('is done to the installed Svelte', () => {
		const file = path.join(
			path.dirname(
				createRequire(import.meta.url).resolve('svelte/package.json')
			),
			'types/index.d.ts'
		);
		const types = readFileSync(file, 'utf8');
		expect(blankSvelteModule(types), 'run npm install').toBe(types);
	});
});
