import { beforeAll, describe, expect, it } from 'vitest';
import { catalogSpecs } from './catalog-testing';
import { catalogFromYaml } from './catalog-yaml';
import { argumentKinds } from './arguments';
import {
	BUNDLED,
	fallbackChain,
	loadLanguage,
	resolvedCatalog,
	resolvedLanguage,
	addMessages,
	SOURCE,
	translator,
	withSourceArguments,
	type Catalog
} from './index';

catalogSpecs(
	import.meta.glob<string>(['./*.{yaml,json}', './message-args.ts'], {
		query: '?raw',
		import: 'default',
		eager: true
	})
);

describe('reading a catalog source', () => {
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
	beforeAll(() => loadLanguage('cs'));
	it('falls back from a region to its language, then to English', () => {
		expect(fallbackChain('cs-CZ')).toEqual(['cs-CZ', 'cs', 'en']);
		expect(fallbackChain('en-GB')).toEqual(['en-GB', 'en']);
	});
	it('says plurals the language’s way', () => {
		const t = translator('cs-CZ');
		expect(
			[1, 3, 5].map((count) =>
				t('common.itemCount', { count, n: String(count) })
			)
		).toEqual(['1 položka', '3 položky', '5 položek']);
		expect(translator('en-US')('common.itemCount', { count: 1, n: '1' })).toBe(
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
		expect(t('common.itemCount', { count: 2, n: '2' })).toBe('2 items');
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
			'common.itemCount': '{count, plural, one {# Eintrag} other {# Einträge}}'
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
		expect(t('common.itemCount', { count: 2, n: '2' })).toBe('2 Einträge');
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

/** Reads the message the chain picks the long way: each catalog in order, bundled after the reader's. */
const catalogMessage = (
	key: keyof Catalog,
	locale: string,
	extra: Record<string, Catalog>
) =>
	fallbackChain(locale)
		.flatMap((l) => [extra[l]?.[key], BUNDLED[l]?.[key]])
		.find((m) => m !== undefined);

describe('loading a language', () => {
	const say = (locale: string, key: string) =>
		(translator(locale) as (k: string) => string)(key);

	it('shows English until the language has loaded, then its own words', async () => {
		expect(say('uk', 'common.copy')).toBe('Copy');
		await loadLanguage('uk-UA');
		expect(say('uk', 'common.copy')).toBe('Копіювати');
	});
	it('loads a plugin’s words with the language, and those of a plugin added later at once', async () => {
		addMessages('early', {
			en: { 'early.hi': 'Hi' },
			sk: () => Promise.resolve({ 'early.hi': 'Ahoj' })
		});
		expect(say('sk', 'early.hi')).toBe('Hi');
		await loadLanguage('sk');
		expect(say('sk', 'early.hi')).toBe('Ahoj');
		expect(say('sk', 'common.copy')).toBe('Kopírovať');
		addMessages('late', {
			en: { 'late.hi': 'Hi' },
			sk: () => Promise.resolve({ 'late.hi': 'Servus' })
		});
		await expect.poll(() => say('sk', 'late.hi')).toBe('Servus');
	});
	it('refuses a plugin’s loaded message that isn’t its own', async () => {
		addMessages('sly', {
			en: { 'sly.hi': 'Hi' },
			cs: () => Promise.resolve({ 'table.range': 'Mine' })
		});
		await expect(loadLanguage('cs')).resolves.toBeUndefined();
		expect(BUNDLED.cs?.['table.range']).not.toBe('Mine');
	});
});

describe('the language the words are actually in', () => {
	it('follows the fallback chain to a catalog, and English when none has one', () => {
		expect(resolvedLanguage('en-US')).toBe('en');
		expect(resolvedLanguage('cs-CZ')).toBe('cs');
		expect(resolvedLanguage('zh-CN')).toBe('en');
	});
	it('counts a reader’s own catalog, even a partial one', () => {
		const extra: Record<string, Catalog> = {
			'zh-CN': { 'common.copy': '复制' }
		};
		expect(resolvedLanguage('zh-CN', extra)).toBe('zh-CN');
		// A more specific tag without a catalog falls to the one that has it.
		expect(resolvedLanguage('zh-TW', extra)).toBe('en');
	});
});

describe('argumentKinds', () => {
	it('takes every option a name is chosen by, where a message chooses by it twice', () => {
		const message =
			'Save {kind, select, aui {these options} css {these styles} other {these}}: {kind, select, schema {it saves} other {they save}}.';
		expect(argumentKinds(message)).toEqual({
			kind: { kind: 'select', options: ['aui', 'css', 'schema'] }
		});
	});
});
