import { describe, expect, it } from 'vitest';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { exampleGroups, examples, loadExample } from './index';

describe('examples', () => {
	it('load their labels files by language', async () => {
		const orders = examples().find((e) => e.id === '01-orders')!;
		expect(Object.keys(orders.labels ?? {})).toEqual(['cs']);
		expect((await loadExample(orders)).labels.cs).toContain('"Stav"');
	});

	it("gather the app's own files in one category", () => {
		const own = exampleGroups().find(
			(g) => g.category === '09-arbitrary-ui-files'
		)!;
		expect(own.name).toBe('Arbitrary UI files');
		expect(own.examples.map((e) => e.id).sort()).toEqual([
			'arbitrary-ui-translations',
			'hints-schema',
			'npm-package',
			'npm-package-lock'
		]);
	});

	it("show this repo's package.json as it is now", async () => {
		const own = examples().find((e) => e.id === 'npm-package')!;
		const root = await import('../../../package.json');
		expect(JSON.parse((await loadExample(own)).text)).toEqual(root.default);
	});

	it("show the app's own translations side by side, each message's comment with it", async () => {
		const ui = examples().find((e) => e.id === 'arbitrary-ui-translations')!;
		expect(Object.keys(ui.files ?? {}).sort()).toEqual([
			'cs.yaml',
			'en.yaml',
			'sk.yaml',
			'uk.yaml'
		]);
		const loaded = await loadExample(ui);
		const r = parseResponse(loaded.text);
		expect(Object.keys(r.value as object)).toEqual(['en', 'cs', 'sk', 'uk']);
		expect(loaded.hints).toContain('pivot');
		expect(r.comments?.['$.en.app.saveTitle']?.description).toMatch(/Ctrl\+S/);
	});
});
