import { describe, expect, it } from 'vitest';
import { labelsFor, parseAllLanguages } from '@arbitrary-ui/core/infer/hints';
import { humanizeKey } from '@arbitrary-ui/core/infer/keys';
import { examples, loadExample } from './index';

/** Holds the examples' shared labels: every example's, and a category's. */
const shared = import.meta.glob<string>(['./labels.json', './*/labels.json'], {
	query: '?raw',
	import: 'default',
	eager: true
});
const LANGUAGES = ['cs', 'sk', 'uk'];

describe("the examples' shared labels", () => {
	it('include the one beside the categories', () => {
		expect(Object.keys(shared)).toContain('./labels.json');
	});

	for (const [path, text] of Object.entries(shared))
		describe(path, () => {
			it('parse, keyed by field name', () => {
				expect(parseAllLanguages(text, 'name').errors).toEqual([]);
			});

			it("word every field in Czech, Slovak and Ukrainian, and in English only where the key's own words fall short", () => {
				type Wording = string | { label?: string };
				const entries = Object.entries(
					JSON.parse(text) as Record<string, Record<string, Wording>>
				);
				for (const [field, byLanguage] of entries) {
					expect(Object.keys(byLanguage), field).toEqual(
						expect.arrayContaining(LANGUAGES)
					);
					const en = byLanguage.en;
					const label = typeof en === 'object' ? en.label : en;
					if (label !== undefined)
						expect(label.toLowerCase(), field).not.toBe(
							humanizeKey(field).toLowerCase()
						);
				}
			});
		});

	it('are never listed as an example', () => {
		expect(
			examples().filter((e) => e.file?.toLowerCase() === 'labels.json')
		).toEqual([]);
	});

	it("word an example in its reader's language: the nearest file wins, its own labels over them", async () => {
		const byId = (id: string) => examples().find((e) => e.id === id)!;
		const wording = async (id: string, language: string) => {
			const l = await loadExample(byId(id));
			return labelsFor(
				{
					byLanguage: l.labels,
					own: l.ownLabels,
					folders: l.folderLabels
				},
				language
			);
		};
		// Every example's file.
		expect((await wording('27-more-charts', 'cs')).revenue?.label).toBe(
			'Tržby'
		);
		expect((await wording('06-large-table', 'uk')).customer?.label).toBe(
			'Клієнт'
		);
		// The tables' own, nearer.
		expect(
			(await wording('02-orders-with-nested-objects', 'sk')).name?.label
		).toBe('Meno');
		// An example's own, over both.
		expect((await wording('36-pinned-columns', 'sk')).name?.label).toBe(
			'Názov'
		);
		const orders = await wording('01-orders', 'cs');
		expect(orders.items?.label).toBe('Počet položek');
		expect(orders.status?.values?.paid).toBe('zaplaceno');
		// A folder example's own labels.json, over the shared one.
		expect(
			(await wording('66-orders-and-invoices-in-three-languages', 'cs'))
				.orderNumber?.label
		).toBe('Objednávka');
	});
});
