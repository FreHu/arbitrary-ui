import { describe, expect, it } from 'vitest';
import { editorTrusts } from './trusted-domains';

const SCHEMA = 'https://json.example.com/schemas/orders.json';

describe('editorTrusts', () => {
	it.each([
		'https://json.example.com',
		'https://json.example.com/',
		'https://JSON.example.com/schemas',
		'https://json.example.com/schemas/',
		SCHEMA,
		'https://*.example.com',
		'https://*.json.example.com',
		'*'
	])('takes an address %s covers', (entry) =>
		expect(editorTrusts(SCHEMA, { [entry]: true })).toBe(true)
	);

	it.each([
		'http://json.example.com',
		'https://example.com',
		'https://json.example.com:8443',
		'https://json.example.com/schema',
		'https://json.example.com/schemas/orders',
		'https://*.ample.com',
		'json.example.com',
		'*.example.com',
		'https://',
		''
	])('refuses one %s doesn’t', (entry) =>
		expect(editorTrusts(SCHEMA, { [entry]: true })).toBe(false)
	);

	it('goes by the first entry that matches, false among them', () => {
		const blocked = { [SCHEMA]: false, 'https://json.example.com': true };
		expect(editorTrusts(SCHEMA, blocked)).toBe(false);
		expect(editorTrusts('https://json.example.com/other.json', blocked)).toBe(
			true
		);
		expect(
			editorTrusts(SCHEMA, { 'https://*.example.com': true, [SCHEMA]: false })
		).toBe(true);
	});

	it('takes this machine whatever the setting says', () => {
		for (const host of ['localhost', 'localhost:80', '127.0.0.1:8123', '[::1]'])
			expect(editorTrusts(`http://${host}/s.json`, { '*': false }), host).toBe(
				true
			);
		expect(editorTrusts('http://127.0.0.2/s.json', {})).toBe(false);
		expect(editorTrusts('http://localhost.example.com/s.json', {})).toBe(false);
	});

	it('takes nothing else where the setting is empty', () =>
		expect(editorTrusts(SCHEMA, {})).toBe(false));
});
