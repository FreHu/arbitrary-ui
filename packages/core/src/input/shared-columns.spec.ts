// What two files say of one column of a diff, made into one set of options.
import { describe, expect, it } from 'vitest';
import { t } from '../i18n/language.svelte';
import { EACH, pathPattern, type AuiFile } from '../infer/aui';
import { openTogether } from './open-together';

/** Opens two files, each with its own aui file where given, and the comparison's where given. */
function compared(
	[a, b]: [string, string],
	{
		ext = 'csv',
		old,
		new: next,
		own
	}: { ext?: string; old?: AuiFile; new?: AuiFile; own?: AuiFile } = {}
) {
	const aui = (name: string, file: AuiFile | undefined) =>
		file ? [{ name, text: JSON.stringify(file) }] : [];
	const c = openTogether([
		{ name: `x-old.${ext}`, text: a },
		{ name: `x-new.${ext}`, text: b },
		...aui('x-old.aui.json', old),
		...aui('x-new.aui.json', next),
		...aui('x.aui.json', own)
	]);
	return {
		problems: c.problems,
		column: (name: string) => c.statedIn('en')?.[pathPattern([EACH, name])]
	};
}

const told = (pattern: string, option: string, names: string[]) =>
	names.map((name) => ({
		name,
		error: t('aui.errorFilesDisagree', { pattern, option })
	}));

const AMOUNTS: [string, string] = ['id,total\nA,10\n', 'id,total\nA,12\n'];

describe('the columns two compared files share', () => {
	it('keep a log’s level names and a CSV’s heading', () => {
		const log = (level: number) =>
			[level, 30]
				.map((l, i) => `{"id":${i},"level":${l},"time":1,"msg":"m"}\n`)
				.join('');
		const logs = compared([log(40), log(50)], { ext: 'ndjson' });
		expect(logs.column('level')).toMatchObject({
			format: 'chip',
			values: { 40: 'warn', 50: 'error' }
		});
		const csv = compared([
			'id,unit_price EUR\nA,1\n',
			'id,unit_price EUR\nA,2\n'
		]);
		expect(csv.column('unit_price EUR')).toEqual({ label: 'unit_price EUR' });
	});

	it('show the most decimals either file writes, so no digit is hidden', () => {
		const rates = (a: string, b: string) =>
			compared([`id,rate\nA,${a}\n`, `id,rate\nA,${b}\n`]).column('rate');
		expect(rates('1.23', '1.234')).toEqual({ sourceDecimals: 3 });
		expect(rates('1.50', '2')).toEqual({ sourceDecimals: 2 });
		// A column written with differing decimals states none: its numbers say how many they need.
		expect(
			compared([
				'id,rate\nA,1.50\nB,2.50\n',
				'id,rate\nA,1.5\nB,2.125\n'
			]).column('rate')
		).toEqual({ sourceDecimals: 3 });
	});

	it('count the decimals of a number JavaScript writes with an exponent, and none of its float noise', () => {
		const prices = (a: string, b: string) =>
			compared([
				'id,price\nA,1.50\nB,2.50\n',
				`id,price\nA,${a}\nB,${b}\n`
			]).column('price');
		expect(prices('1.5', '0.00000012')).toEqual({ sourceDecimals: 8 });
		expect(prices('1.5', '0.00000000000012')).toEqual({ sourceDecimals: 14 });
		expect(prices('1', '0.30000000000000004')).toEqual({ sourceDecimals: 2 });
	});

	it('take a heading from the first file that has one, an aui file’s before a file’s own', () => {
		expect(
			compared(['id,unit_price EUR\nA,1\n', 'id,unit_price EUR\nA,2\n'], {
				new: { 'unit_price EUR': { label: 'New' } }
			}).column('unit_price EUR')?.label
		).toBe('New');
		expect(
			compared(AMOUNTS, {
				old: { total: { label: 'Old' } },
				new: { total: { label: 'New' } }
			}).column('total')?.label
		).toBe('Old');
	});

	it('take a currency only where both say the same, or the other has no amount', () => {
		const eur = { total: { currency: 'EUR' } };
		const usd = { total: { currency: 'USD' } };
		const names = ['x-old.aui.json', 'x-new.aui.json'];
		const same = compared(AMOUNTS, { old: eur, new: eur });
		expect(same.column('total')).toEqual({ currency: 'EUR' });
		expect(same.problems).toEqual([]);

		const apart = compared(AMOUNTS, { old: eur, new: usd });
		expect(apart.column('total')).toBeUndefined();
		expect(apart.problems).toEqual(told('$[].total', 'currency', names));

		const one = compared(AMOUNTS, { old: eur });
		expect(one.column('total')).toBeUndefined();
		expect(one.problems).toEqual(
			told('$[].total', 'currency', ['x-old.aui.json', 'x-new.csv'])
		);

		const empty = compared(['id,total\nA,10\n', 'id,total\nA,\n'], {
			old: eur
		});
		expect(empty.column('total')).toEqual({ currency: 'EUR' });
		expect(empty.problems).toEqual([]);
	});

	it('take the names of values one value at a time', () => {
		const c = compared(['id,s\nA,40\n', 'id,s\nA,50\n'], {
			old: { s: { values: { 40: 'warn', 50: 'error' } } },
			new: { s: { values: { 40: 'closed', 60: 'fatal' } } }
		});
		expect(c.column('s')?.values).toEqual({ 50: 'error', 60: 'fatal' });
		expect(c.problems).toEqual(
			told('$[].s', 'values["40"]', ['x-old.aui.json', 'x-new.aui.json'])
		);
	});

	it('say nothing of a disagreement the comparison’s own aui file settles', () => {
		const c = compared(AMOUNTS, {
			old: { total: { currency: 'EUR' } },
			new: { total: { currency: 'USD' } },
			own: { total: { currency: 'CZK' } }
		});
		expect(c.problems).toEqual([]);
	});

	it('work a CLEF log’s level out by the fields either log has', () => {
		const line = (level: string) =>
			`{"@t":"2026-01-01T00:00:00Z","@mt":"hi",${level}"id":1}\n`;
		const c = openTogether([
			{ name: 'a.clef', text: line('').repeat(2) },
			{ name: 'b.clef', text: line('"@l":"Error",').repeat(2) }
		]);
		expect(c.statedIn('en')?.$?.compute?.level).toContain('@l');
	});
});
