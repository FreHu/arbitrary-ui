import { expect, it } from 'vitest';
import { pickedUiTests, uiTests } from '../lib/ui-tests.ts';

it('each file of UI tests says on its first line what it covers', () => {
	expect(uiTests().filter((f) => !f.covers)).toEqual([]);
});

it('runs the files named, by name or path, and none without a name', () => {
	const files = ['editing', 'typing'];
	const pick = (...args: string[]) => pickedUiTests(args, files);
	expect(pick().picked).toEqual([]);
	expect(pick('--all').picked).toEqual(files);
	expect(pick('ui-tests/typing.uitest.ts', '--test-only')).toEqual({
		picked: ['typing'],
		unknown: [],
		flags: ['--test-only']
	});
	expect(pick('edting').unknown).toEqual(['edting']);
});
