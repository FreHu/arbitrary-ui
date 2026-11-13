import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { argumentKinds, messageArgsModule } from './arguments';
import { catalogFromYaml } from './source';
import {
	BUNDLED,
	fallbackChain,
	resolvedCatalog,
	SOURCE,
	translator,
	withSourceArguments,
	type Catalog
} from './index';

describe('bundled catalogs', () => {
	const source = BUNDLED[SOURCE] as Required<Catalog>;
	for (const [locale, catalog] of Object.entries(BUNDLED)) {
		if (locale === SOURCE) continue;
		it(`${locale} has every message, no others, with the same arguments used the same way`, () => {
			expect(Object.keys(catalog).sort()).toEqual(Object.keys(source).sort());
			// Names, what each is used as (counted, chosen by, shown), and a select's options.
			for (const [key, message] of Object.entries(catalog))
				expect([key, argumentKinds(message)]).toEqual([
					key,
					argumentKinds(source[key as keyof Catalog])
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

	it('message-args.ts is what en.yaml says: run npm run i18n after editing it', () => {
		expect(readFileSync(join(dir, 'message-args.ts'), 'utf8')).toBe(
			messageArgsModule(BUNDLED[SOURCE] as Record<string, string>)
		);
	});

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
		expect(
			t('table.range', {
				first: 1,
				last: 25,
				total: 60
			})
		).toBe('1–25 von 60');
		expect(t('count.items', { count: 2, n: '2' })).toBe('2 items');
	});
	it('a broken message shows as written', () => {
		const t = translator('xx', { xx: { 'table.range': '{first' } });
		expect(
			t('table.range', {
				first: 1,
				last: 2,
				total: 3
			})
		).toBe('{first');
	});
	it('a message missing an argument shows as written instead of throwing', () => {
		const t = translator('en') as (k: string, v?: object) => string;
		expect(t('table.range', { first: 1, last: 2 })).toBe(
			BUNDLED.en['table.range']
		);
	});
	it('a reader’s message naming an argument English doesn’t have shows in English', () => {
		// As the app reads a reader's catalog file.
		const de = withSourceArguments({
			'table.range': '{first}–{last} von {totl}',
			'count.items': '{count, plural, one {# Eintrag} other {# Einträge}}'
		});
		const t = translator('de', { de });
		expect(
			t('table.range', {
				first: 1,
				last: 25,
				total: 60
			})
		).toBe('1–25 of 60');
		// Fewer arguments than English is fine.
		expect(t('count.items', { count: 2, n: '2' })).toBe('2 Einträge');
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
