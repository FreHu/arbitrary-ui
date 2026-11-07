import { describe, expect, it } from 'vitest';
import { examplesFrom } from '@arbitrary-ui/core/examples';
import { exampleGroups, examples, loadExample } from './index';

describe("a plugin's examples", () => {
	const decks = examplesFrom({
		data: { './06-decks/40-quarterly.json': async () => '{"deck":"Q3"}' }
	});

	it('are listed with the app’s when a host passes them, in their category’s place', async () => {
		const groups = exampleGroups(decks).map((g) => g.name);
		expect(groups.indexOf('Decks')).toBe(groups.indexOf('Charts') + 1);
		const e = examples(decks).find((x) => x.id === '40-quarterly')!;
		expect(e.name).toBe('Quarterly');
		expect((await loadExample(e)).text).toBe('{"deck":"Q3"}');
	});
	it('are not listed otherwise', () => {
		expect(exampleGroups().map((g) => g.name)).not.toContain('Decks');
	});
});
