import { ESLint, Linter } from 'eslint';
import { globSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const src = (pattern: string) =>
	globSync(pattern, {
		cwd: path.resolve(import.meta.dirname, '../../packages/core/src'),
		exclude: (f) => /\.spec\.ts$/.test(f)
	})
		.map((f) => f.replaceAll('\\', '/'))
		.sort();

describe('core', () => {
	it('has no components', () => {
		expect(src('**/*.svelte')).toEqual([]);
	});
	it('is plain TypeScript apart from the runes modules named here', () => {
		expect(src('**/*.svelte.ts')).toEqual([
			'i18n/language.svelte.ts',
			// Reads the guesses' limit from the reader's display setting, as views follow it.
			'infer/sample.svelte.ts',
			// Colors code again once twinkleplop, loaded on first use, is there.
			'infer/values/syntax-loader.svelte.ts',
			'input/debounced.svelte.ts'
		]);
	});
});

// Holds eslint.config.js to its import rules: with no file breaking them, a pattern that matched
// nothing would pass lint just the same. The rule's options come from the config for each
// file (calculateConfigForFile, which parses nothing); ESLint's own rule then runs alone, under the
// plain parser. Linting through the whole config instead built a TypeScript program per package:
// seconds of type information that no-restricted-imports never reads.
describe('lint keeps dependencies running one way', () => {
	const root = path.resolve(import.meta.dirname, '../..');
	const eslint = new ESLint({ cwd: root });
	const linter = new Linter();
	const core = 'packages/core/src/infer/keys.ts';
	const viewer = 'packages/viewer/src/render/canvas.ts';
	const music = 'packages/music/src/core.ts';
	const math = 'packages/math/src/core.ts';
	const diagrams = 'packages/diagrams/src/core.ts';
	const shipped = 'packages/shipped/src/plugins.ts';
	const examples = 'packages/examples/src/index.ts';
	const web = 'apps/web/src/web/example-files.ts';
	const webview = 'apps/vscode/src/webview/main.ts';

	/** Holds each file's options for the rule, from the config. */
	const options = new Map<string, Linter.RuleEntry>();
	beforeAll(async () => {
		for (const file of [
			...[core, viewer, music, math, diagrams],
			...[shipped, examples, web, webview]
		]) {
			const config = await eslint.calculateConfigForFile(path.join(root, file));
			const entry = config?.rules?.['no-restricted-imports'];
			if (!entry)
				throw new Error(`${file}: no no-restricted-imports in the config`);
			options.set(file, entry);
		}
	}, 60_000);

	const restricted = async (file: string, specifier: string) =>
		linter
			.verify(`import x from '${specifier}';\nexport const y = x;\n`, {
				languageOptions: { sourceType: 'module' },
				rules: { 'no-restricted-imports': options.get(file)! }
			})
			.some((m) => m.ruleId === 'no-restricted-imports');

	it.each([
		[core, '@arbitrary-ui/viewer/themes/index'],
		[core, '../../../viewer/src/themes/index'],
		[core, '../../../examples/src/index'],
		[core, 'arbitrary-ui-vscode/src/protocol'],
		[core, '../../../../apps/web/src/csp'],
		[viewer, '../../../examples/src/index'],
		[viewer, 'arbitrary-ui-vscode/src/protocol'],
		[viewer, '@arbitrary-ui/web/csp'],
		[core, '@arbitrary-ui/music/core'],
		[viewer, '@arbitrary-ui/music/core'],
		[viewer, '@arbitrary-ui/shipped/plugins'],
		[music, '@arbitrary-ui/shipped/plugins'],
		[music, '@arbitrary-ui/web/csp'],
		[core, '@arbitrary-ui/math/core'],
		[viewer, '@arbitrary-ui/math/viewer'],
		[math, '@arbitrary-ui/shipped/plugins'],
		[viewer, '@arbitrary-ui/diagrams/viewer'],
		[diagrams, '@arbitrary-ui/shipped/plugins'],
		// What runs in a page has no Node.
		[core, '@arbitrary-ui/node/write-in-place'],
		[core, '../../../node/src/write-in-place'],
		[viewer, '@arbitrary-ui/node/write-in-place'],
		[music, '@arbitrary-ui/node/write-in-place'],
		[shipped, '@arbitrary-ui/node/write-in-place'],
		[examples, '@arbitrary-ui/node/write-in-place'],
		[web, '@arbitrary-ui/node/write-in-place'],
		[webview, '@arbitrary-ui/node/write-in-place'],
		[webview, '@arbitrary-ui/shipped/examples'],
		[shipped, '@arbitrary-ui/web/csp'],
		[examples, '../../../apps/web/src/csp']
	])('%s may not import %s', async (file, specifier) => {
		expect(await restricted(file, specifier)).toBe(true);
	});

	it.each([
		[core, './values'],
		[viewer, '@arbitrary-ui/core/infer/wire'],
		[music, '@arbitrary-ui/viewer/plugins']
	])('%s may import %s', async (file, specifier) => {
		expect(await restricted(file, specifier)).toBe(false);
	});
});
