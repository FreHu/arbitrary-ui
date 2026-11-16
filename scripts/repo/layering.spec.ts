import { ESLint } from 'eslint';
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
	it('is plain TypeScript apart from two runes modules', () => {
		expect(src('**/*.svelte.ts')).toEqual([
			'i18n/language.svelte.ts',
			'input/debounced.svelte.ts'
		]);
	});
});

describe('lint keeps dependencies running one way', () => {
	const root = path.resolve(import.meta.dirname, '../..');
	const eslint = new ESLint({
		cwd: root,
		ruleFilter: ({ ruleId }) => ruleId === 'no-restricted-imports'
	});
	const restricted = async (file: string, specifier: string) => {
		const [result] = await eslint.lintText(
			`import x from '${specifier}';\nexport const y = x;\n`,
			{
				filePath: path.join(root, file)
			}
		);
		return result.messages.some((m) => m.ruleId === 'no-restricted-imports');
	};
	const core = 'packages/core/src/infer/keys.ts';
	const viewer = 'packages/viewer/src/render/canvas.ts';
	const music = 'packages/music/src/core.ts';
	const math = 'packages/math/src/core.ts';
	const diagrams = 'packages/diagrams/src/core.ts';

	// ESLint's first lint of a package builds its config and parser: seconds under a full run's
	// load, which would land on whichever case came first.
	beforeAll(
		() =>
			Promise.all(
				[core, viewer, music, math, diagrams].map((f) =>
					restricted(f, './warm-up')
				)
			),
		60_000
	);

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
		[diagrams, '@arbitrary-ui/shipped/plugins']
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
