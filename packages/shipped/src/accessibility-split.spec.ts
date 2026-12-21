import { expect, it } from 'vitest';
import testing from './accessibility-testing.ts?raw';

const files = import.meta.glob<string>(
	'./accessibility-examples-*.svelte.spec.ts',
	{
		query: '?raw',
		import: 'default',
		eager: true
	}
);

it('the examples’ accessibility files audit every share, each once', () => {
	const shares = Number(/SHARES = (\d+)/.exec(testing)?.[1]);
	const audited = Object.values(files).map((f) =>
		Number(/auditExamples\((\d+)\)/.exec(f)?.[1])
	);
	expect(audited.sort((a, b) => a - b)).toEqual(
		Array.from({ length: shares }, (_, i) => i)
	);
});
