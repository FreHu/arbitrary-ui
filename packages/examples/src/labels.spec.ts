import { describe, expect, it } from 'vitest';
import { readAui, type Wording } from '@arbitrary-ui/core/infer/aui';
import { humanizeKey } from '@arbitrary-ui/core/infer/keys';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { examples, loadExample } from './index';

/** Holds the categories' aui files, which `npm run examples` writes from scripts/examples/shared-labels.json. */
const shared = import.meta.glob<string>('./*/aui.json', {
	query: '?raw',
	import: 'default',
	eager: true
});
const LANGUAGES = ['cs', 'sk', 'uk'];
const CHECK_TRANSLATIONS = import.meta.env.VITE_CHECK_TRANSLATIONS === '1';

describe("the categories' aui files", () => {
	it('word the tables', () => {
		expect(Object.keys(shared)).toContain('./tables/aui.json');
	});

	for (const [path, text] of Object.entries(shared))
		describe(path, () => {
			it('parse, keyed by field name', () => {
				expect(readAui(text, 'name').errors).toEqual([]);
			});

			it("word every field in Czech, Slovak and Ukrainian, and in English only where the key's own words fall short", () => {
				const { file } = readAui(text, 'name');
				const check = (field: string, w: Wording | undefined) => {
					if (w === undefined) return;
					expect(typeof w, field).toBe('object');
					const byLanguage = w as Record<string, string>;
					if (CHECK_TRANSLATIONS)
						expect(Object.keys(byLanguage), field).toEqual(
							expect.arrayContaining(LANGUAGES)
						);
					if (byLanguage.en !== undefined)
						expect(byLanguage.en.toLowerCase(), field).not.toBe(
							humanizeKey(field).toLowerCase()
						);
				};
				for (const [field, options] of Object.entries(file)) {
					check(field, options.label);
					if (CHECK_TRANSLATIONS)
						for (const w of Object.values(options.values ?? {}))
							expect(
								Object.keys(typeof w === 'object' ? w : {}),
								field
							).toEqual(expect.arrayContaining(LANGUAGES));
				}
			});
		});

	it('are never listed as an example', () => {
		expect(
			examples().filter((e) => e.file?.toLowerCase() === 'aui.json')
		).toEqual([]);
	});

	it("word an example in its reader's language: its own aui file over its category's", async () => {
		const byId = (id: string) => examples().find((e) => e.id === id)!;
		const wording = async (id: string, language: string) => {
			const l = await loadExample(byId(id));
			return documentOptions({
				aui: l.auiText,
				parts: l.parts,
				folders: l.folderAui,
				language
			}).auiOptions;
		};
		// A category's file.
		expect((await wording('chart-types', 'cs')).revenue?.label).toBe('Tržby');
		expect((await wording('2000-orders', 'uk')).customer?.label).toBe('Клієнт');
		// The tables' own.
		expect(
			(await wording('orders-with-nested-objects', 'sk')).name?.label
		).toBe('Meno');
		// An example's own, over its category's.
		expect(
			(await wording('wide-table-with-pinned-columns', 'sk')).name?.label
		).toBe('Názov');
		const orders = await wording('orders', 'cs');
		expect(orders.items?.label).toBe('Počet položek');
		expect(orders.status?.values?.paid).toBe('zaplaceno');
		// A folder example's own aui.json.
		expect(
			(await wording('labels-in-three-languages', 'cs')).orderNumber?.label
		).toBe('Objednávka');
	});
});
