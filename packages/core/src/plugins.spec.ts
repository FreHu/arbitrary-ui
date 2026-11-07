import { describe, expect, it } from 'vitest';
import { resolvedCatalog, translator, type MessageKey } from './i18n/index';
import { install } from './plugins';

describe("a plugin's words", () => {
	install({
		name: 'demo',
		messages: {
			en: { 'demo.hello': 'Hello {name}', 'demo.bye': 'Bye' },
			cs: { 'demo.hello': 'Ahoj {name}' }
		}
	});
	const say = (locale: string, key: string, values?: Record<string, string>) =>
		(
			translator(locale) as (
				k: MessageKey,
				v?: Record<string, string>
			) => string
		)(key as MessageKey, values);

	it('join the app’s, each language its own, English for what one lacks', () => {
		expect(say('cs', 'demo.hello', { name: 'Aničko' })).toBe('Ahoj Aničko');
		expect(say('cs-CZ', 'demo.bye')).toBe('Bye');
	});
	it('are carried by a page that holds one language', () => {
		expect(resolvedCatalog('cs')).toMatchObject({
			'demo.hello': 'Ahoj {name}',
			'demo.bye': 'Bye'
		});
	});
	it('start with its name, so it can take no one else’s', () => {
		expect(() =>
			install({ name: 'rude', messages: { en: { 'table.range': 'Mine' } } })
		).toThrow('rude: message table.range doesn\'t start with "rude."');
	});
});
