import { IntlMessageFormat } from 'intl-messageformat';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogFromYaml } from './source';
import {
	BUNDLED,
	fallbackChain,
	resolvedCatalog,
	SOURCE,
	translator,
	type Catalog
} from './index';

/** The argument names a message uses, plural and select branches included. */
function argumentsOf(message: string): string[] {
	const names = new Set<string>();
	const walk = (nodes: unknown[]) => {
		for (const n of nodes as {
			value?: unknown;
			type: number;
			options?: Record<string, { value: unknown[] }>;
			children?: unknown[];
		}[]) {
			// Literal (0) and pound (7) carry no name.
			if (n.type !== 0 && n.type !== 7 && typeof n.value === 'string')
				names.add(n.value);
			for (const o of Object.values(n.options ?? {})) walk(o.value);
			if (n.children) walk(n.children);
		}
	};
	walk(new IntlMessageFormat(message, 'en').getAst());
	return [...names].sort();
}

describe('bundled catalogs', () => {
	const source = BUNDLED[SOURCE] as Required<Catalog>;
	for (const [locale, catalog] of Object.entries(BUNDLED)) {
		if (locale === SOURCE) continue;
		it(`${locale} has every message, no others, with the same arguments`, () => {
			expect(Object.keys(catalog).sort()).toEqual(Object.keys(source).sort());
			for (const [key, message] of Object.entries(catalog))
				expect([key, argumentsOf(message)]).toEqual([
					key,
					argumentsOf(source[key as keyof Catalog])
				]);
		});
	}
});

describe('catalog sources', () => {
	const dir = import.meta.dirname;
	for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
		const locale = file.replace(/\.yaml$/, '');
		it(`${file} is what ${locale}.json says: run npm run i18n after editing it`, () => {
			const { messages, errors } = catalogFromYaml(
				readFileSync(join(dir, file), 'utf8')
			);
			expect(errors).toEqual([]);
			expect(messages).toEqual(BUNDLED[locale]);
		});
	}

	it('refuses an unquoted message, which YAML would cut at its first " #"', () => {
		const { messages, errors } = catalogFromYaml(
			'app:\n  more: …and # more\n  ok: "…and # more"\n'
		);
		expect(messages['app.more']).toBeUndefined();
		expect(messages['app.ok']).toBe('…and # more');
		expect(errors).toEqual([
			'line 2: quote the message, or write it as a block (| or >)'
		]);
	});

	it('refuses an unquoted plural, which YAML reads as a mapping', () => {
		const { messages, errors } = catalogFromYaml(
			'table:\n  rows: {count, plural, one {# row} other {# rows}}\n'
		);
		expect(messages).toEqual({});
		expect(errors.length).toBeGreaterThan(0);
	});

	it('refuses an unquoted key that YAML 1.1 tools read as a boolean', () => {
		const { messages, errors } = catalogFromYaml(
			"value:\n  no: 'No'\n  'yes': 'Yes'\n  nope: 'Nope'\n"
		);
		expect(Object.keys(messages)).toEqual([
			'value.no',
			'value.yes',
			'value.nope'
		]);
		expect(errors).toEqual([
			"line 2: quote the key 'no', which YAML 1.1 tools read as true, false or null"
		]);
	});
});

describe('translator', () => {
	it('falls back from a region to its language, then to English', () => {
		expect(fallbackChain('cs-CZ')).toEqual(['cs-CZ', 'cs', 'en']);
		expect(fallbackChain('en-GB')).toEqual(['en-GB', 'en']);
	});
	it('says plurals the language’s way', () => {
		const t = translator('cs-CZ');
		expect(
			[1, 3, 5].map((count) => t('count.items', { count, n: String(count) }))
		).toEqual(['1 položka', '3 položky', '5 položek']);
		expect(translator('en-US')('count.items', { count: 1, n: '1' })).toBe(
			'1 item'
		);
	});
	it('a reader’s catalog adds a language, missing messages fall back to English', () => {
		const t = translator('de-AT', {
			de: { 'table.range': '{first}–{last} von {total}' }
		});
		expect(t('table.range', { first: 1, last: 25, total: 60 })).toBe(
			'1–25 von 60'
		);
		expect(t('count.items', { count: 2, n: '2' })).toBe('2 items');
	});
	it('a broken message shows as written', () => {
		const t = translator('xx', { xx: { 'table.range': '{first' } });
		expect(t('table.range', { first: 1, last: 2, total: 3 })).toBe('{first');
	});
	it('one resolved catalog says every message as the whole chain would', () => {
		const extra = { de: { 'table.range': '{first}–{last} von {total}' } };
		const only = resolvedCatalog('de-AT', extra);
		expect(Object.keys(only).sort()).toEqual(
			Object.keys(BUNDLED[SOURCE]).sort()
		);
		const keys = Object.keys(only) as (keyof Catalog)[];
		expect(keys.map((k) => only[k])).toEqual(
			keys.map((k) => catalogMessage(k, 'de-AT', extra))
		);
	});
});

/** The message the chain picks, read the long way: each catalog in order, bundled after the reader's. */
const catalogMessage = (
	key: keyof Catalog,
	locale: string,
	extra: Record<string, Catalog>
) =>
	fallbackChain(locale)
		.flatMap((l) => [extra[l]?.[key], BUNDLED[l]?.[key]])
		.find((m) => m !== undefined);
