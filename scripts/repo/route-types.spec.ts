import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { tracked } from './tracked-files.ts';
import { repoRoot } from '../lib/run.ts';

/**
 * Lists what a route file exports without saying its type: a function, or a const with no annotation.
 * SvelteKit's own check types these by the file's name; TypeScript 7, which `npm run check` runs on,
 * doesn't, so `trailingSlash = 'sometimes'` would pass it. A type or a re-export needs none.
 */
function untypedExports(name: string, text: string): string[] {
	const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
	return file.statements.flatMap((s) => {
		const exported =
			ts.canHaveModifiers(s)
			&& ts
				.getModifiers(s)
				?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
		if (!exported) return [];
		if (ts.isVariableStatement(s))
			return s.declarationList.declarations
				.filter((d) => !d.type)
				.map((d) => d.name.getText());
		return ts.isFunctionDeclaration(s) ? [s.name?.text ?? 'default'] : [];
	});
}

describe('SvelteKit route files', () => {
	const routes = tracked.filter((f) =>
		/^apps\/web\/src\/(routes\/.*\+(page|layout|server)(\.server)?|hooks(\.\w+)?)\.ts$/.test(
			f
		)
	);

	it('are found', () => {
		expect(routes).toContain('apps/web/src/routes/+layout.ts');
	});

	it.each(routes)('%s says the type of each export', (route) => {
		const text = readFileSync(path.join(repoRoot, route), 'utf8');
		expect(
			untypedExports(route, text),
			"give it one: `load: PageLoad` from './$types', `prerender: PrerenderOption` from '@sveltejs/kit'"
		).toEqual([]);
	});

	it('are caught without one: a const, a function, not a type', () => {
		expect(
			untypedExports(
				'+page.ts',
				'export const ssr = true;\nexport const csr: boolean = true;\nexport function load() {}\nexport type A = 1;\nconst own = 2;'
			)
		).toEqual(['ssr', 'load']);
	});
});
