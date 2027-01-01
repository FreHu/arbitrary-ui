// What a change asked of a value does, wherever the value shows: refused with words, flipped, or a field.
import { describe, expect, it, vi } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { RenderSettings, ValueEditing } from './context';
import { settingsApart } from './table/table-state.svelte';
import { changeOf, takesField, type ShownValue } from './value-field';

/** Gives the settings of a host that writes a text holding `written` at every path but `gone`. */
function settings(written: string, masked = false, locale = 'en-US') {
	const write = vi.fn(() => Promise.resolve(undefined));
	const edit = {
		on: true,
		written: (path: Path) => (path[0] === 'gone' ? undefined : written),
		refused: (path: Path) => (path[0] === 'gone' ? 'Not there.' : undefined),
		write,
		columnSamples: () => [],
		turnsToText: () => false,
		now: (path: Path) => path,
		started: () => edit as unknown as ValueEditing
	};
	const s: RenderSettings = {
		...settingsApart({
			auiOptions: {},
			format: { locale, timeZone: 'UTC' },
			ids: new Map()
		}),
		edit: edit as unknown as ValueEditing,
		maskedAt: () => masked
	};
	return { s, write };
}

const shown = (value: unknown, more: Partial<ShownValue> = {}): ShownValue => ({
	path: ['x'],
	value,
	key: 'x',
	label: 'X',
	...more
});
const among = () => ({ among: true });

describe('a value the options name', () => {
	const values = {
		AT: 'Austria',
		DE: 'Germany',
		P: 'Paid',
		PD: 'Paid',
		X1: 'DE'
	};
	/** Opens the field of `value`, and gives what it starts with and what each text typed writes. */
	const field = (
		value: string | number | null,
		names: Record<string, string> = values
	) => {
		const { s, write } = settings(value === null ? 'null' : String(value));
		const change = changeOf(s, shown(value, { options: { values: names } }));
		if (!('field' in change)) throw new Error('no field');
		const edit = change.field('x', (text) => ({ among: text }));
		const writes = async (typed: string) => {
			write.mockClear();
			await edit.save(typed);
			return (write.mock.calls as unknown[][])[0]?.[1];
		};
		return { edit, writes };
	};

	it('opens as its name, F2 as its code, on one line', () => {
		const { edit } = field('AT');
		expect(edit).toMatchObject({
			value: 'Austria',
			asWritten: { value: 'AT' }
		});
		expect(edit.among).toBe(false);
	});

	it.each([
		['a name', 'Germany', 'DE'],
		['a name in other capitals', ' gerMANY ', 'DE'],
		['a code', 'AT', 'AT'],
		['a code that is another one’s name', 'DE', 'DE'],
		['a name two codes share', 'Paid', 'Paid'],
		['such a name with its code, as the cell shows it', 'Paid · PD', 'PD'],
		['what is neither', 'Atlantis', 'Atlantis']
	])('takes %s', async (_, typed, written) => {
		expect(await field('AT').writes(typed)).toBe(written);
		expect(await field(null).writes(typed)).toBe(written);
	});

	it('opens as its code where its name wouldn’t lead back to it', () => {
		expect(field('P').edit.value).toBe('P');
		expect(field('X1').edit.value).toBe('X1');
	});

	it('takes the name of a number, and a number as before', async () => {
		const levels = { 1: 'Low', 3: 'High' };
		const { edit, writes } = field(1, levels);
		expect(edit.value).toBe('Low');
		expect(await writes('high')).toBe('3');
		expect(await writes('2')).toBe('2');
	});

	it('keeps a text without a name in its field of several lines', () => {
		expect(field('Ring twice.').edit).toMatchObject({
			value: 'Ring twice.',
			among: true
		});
	});
});

describe('a change of a value', () => {
	it.each([
		['its view knows why', shown(1, { why: 'By a formula.' }), 'By a formula.'],
		['it holds several values', shown(['a']), t('table.editSeveral')],
		['the text holds it nowhere', shown(1, { path: ['gone'] }), 'Not there.']
	])('is refused with words where %s', (_, v, words) => {
		const { s } = settings('1');
		expect(changeOf(s, v)).toEqual({ refused: words });
		expect(takesField(s, v)).toBe(false);
	});

	it('is refused under a mask, without what it hides', () => {
		const { s } = settings('hush', true);
		expect(changeOf(s, shown('hush'))).toEqual({
			refused: t('value.editMasked')
		});
	});

	it('flips a yes or no in the text’s spelling, only once asked to, and Tab passes it', async () => {
		const { s, write } = settings('TRUE');
		const change = changeOf(s, shown(true));
		if (!('flip' in change)) throw new Error('no flip');
		expect(write).not.toHaveBeenCalled();
		await change.flip();
		expect(write).toHaveBeenCalledWith(['x'], 'FALSE');
		expect(takesField(s, shown(true))).toBe(false);
	});

	it('opens a field in the reader’s spelling, written back in the text’s', async () => {
		const { s, write } = settings('2026-07-12T08:00:00Z');
		const v = shown('2026-07-12T08:00:00Z', { key: 'placed' });
		const change = changeOf(s, v);
		if (!('field' in change)) throw new Error('no field');
		const edit = change.field('x', among);
		expect(edit).toMatchObject({
			value: '7/12/2026',
			among: true,
			asWritten: { value: '2026-07-12T08:00:00Z' }
		});
		await edit.save('7/14/2026');
		expect(write).toHaveBeenCalledWith(['x'], '2026-07-14T08:00:00Z');
	});

	it.each<[string, unknown, boolean, string?]>([
		['3', 3, false],
		['-1.5', -1.5, false],
		['1.5', 1.5, true, 'cs-CZ'],
		['2026-07-12', '2026-07-12', true]
	])(
		'F2 swaps the spelling of %s only where the file has another',
		(written, value, swaps, locale) => {
			const change = changeOf(settings(written, false, locale).s, shown(value));
			if (!('field' in change)) throw new Error('no field');
			const edit = change.field('x', among);
			expect(edit.asWritten?.value).toBe(swaps ? written : undefined);
			expect(edit.value === written).toBe(!swaps);
		}
	);

	it('writes a time typed on the page’s clock on the one its sourceZone names, or refuses it in words', async () => {
		const written = '2026-06-01 10:00';
		const { s: utc, write } = settings(written);
		const s = { ...utc, format: { ...utc.format, timeZone: 'Europe/Prague' } };
		const options = { sourceZone: 'America/New_York' };
		const change = changeOf(s, shown(written, { key: 'starts', options }));
		if (!('field' in change)) throw new Error('no field');
		const { save } = change.field('x', among);
		await save('6/1/2026 17:00');
		expect(write).toHaveBeenLastCalledWith(['x'], '2026-06-01 11:00');
		// New York's clock shows 1:30 twice that night, and the file's text says the first.
		expect(await save('11/1/2026 7:30')).toBe(t('table.editTime'));
		// Prague's clock skips it.
		expect(await save('3/29/2026 2:30')).toBe(t('table.editTime'));
		expect(write).toHaveBeenCalledTimes(1);
	});

	describe('of an empty cell in a column of times', () => {
		/** Types into an empty cell beside `cells`, shown in Prague; gives what is written, or what is said instead. */
		async function fill(
			cells: (string | number)[],
			typed: string,
			options: FieldOptions = {}
		) {
			const { s: utc, write } = settings('');
			const samples = cells.map((value) => ({ value, written: String(value) }));
			const s: RenderSettings = {
				...utc,
				format: { ...utc.format, timeZone: 'Europe/Prague' },
				edit: Object.assign(utc.edit!, {
					columnSamples: (_: Path, fits: (v: unknown) => boolean) =>
						samples.filter((x) => fits(x.value))
				})
			};
			const change = changeOf(s, shown(null, { key: 'startedAt', options }));
			if (!('field' in change)) throw new Error('no field');
			const said = await change.field('x', among).save(typed);
			return said ?? (write.mock.lastCall as unknown[] | undefined)?.[1];
		}
		const EVENTS = [
			'2026-06-14',
			'2026-06-15T10:00:00Z',
			'2026-06-16T11:00:00Z'
		];
		const Z = '2026-06-01T08:00:12Z';
		const example = '6/1/2026, 10:00 AM';
		const missing = t('table.editTimeMissing', { example });
		const other = t('table.editTimeOther', { example });

		it.each<[string, (string | number)[], string, string, FieldOptions?]>([
			['in its zone', [Z], '6/2/2026 17:00', '2026-06-02T15:00:00Z'],
			// The time the sample shows, whose seconds nobody typed.
			['with no seconds', [Z], '6/2/2026 10:00', '2026-06-02T08:00:00Z'],
			['as itself', [Z], '2026-06-01T17:00:00Z', '2026-06-01T17:00:00Z'],
			['as text', [Z], 'TBD', 'TBD'],
			[
				'under sourceZone',
				['2026-06-01 10:00'],
				'6/2/2026 17:00',
				'2026-06-02 11:00',
				{ sourceZone: 'America/New_York' }
			],
			['in seconds', [1780300812], '6/2/2026 17:00', '1780412400'],
			['in milliseconds', [1780300812000], '6/2/2026 17:00', '1780412400000'],
			[
				'as most are',
				['2026-05-30', 'TBD', Z, '2026-06-01T08:00:12.500+02:00', Z, Z],
				'6/2/2026 17:00',
				'2026-06-02T15:00:00Z'
			],
			// Its other cells hold nothing but days, with midnight after them.
			[
				'a day as the others are',
				['2026-06-01T00:00:00', '2026-06-03T00:00:00'],
				'6/2/2026',
				'2026-06-02T00:00:00'
			],
			[
				'a day among more texts',
				['2026-06-14', 'TBD', 'TBD'],
				'6/20/2026',
				'2026-06-20'
			],
			[
				'a day after texts',
				['TBD', 'TBD', 'TBD', '2026-06-14', '2026-06-15'],
				'6/20/2026',
				'2026-06-20'
			],
			// All-day events beside those with a time.
			['a day as the days are', EVENTS, '6/20/2026', '2026-06-20'],
			['a day as the file writes it', EVENTS, '2026-06-20', '2026-06-20'],
			[
				'a time as the times are',
				EVENTS,
				'6/20/2026 17:00',
				'2026-06-20T15:00:00Z'
			],
			['a day in seconds', [1780272000], '6/2/2026', '1780358400']
		])('writes it %s', async (_, cells, typed, to, options) =>
			expect(await fill(cells, typed, options)).toBe(to)
		);

		it.each<[string, (string | number)[], string, string]>([
			['a day alone', [Z], '6/2/2026', missing],
			['a day alone in seconds', [1780300812], '6/2/2026', missing],
			['an hour the clock skips', [Z], '3/29/2026 2:30', other],
			[
				'seconds it has no room for',
				['2026-06-01T08:00Z'],
				'6/2/2026 17:00:05',
				other
			],
			[
				'a time among days',
				['2026-06-01'],
				'6/2/2026 17:00',
				t('table.editTimeColumn')
			]
		])('says why it doesn’t write %s', async (_, cells, typed, said) =>
			expect(await fill(cells, typed)).toBe(said)
		);
	});

	it('asks where the field goes, as a text only for one', () => {
		const asked = (value: unknown, written: string) => {
			const place = vi.fn(among);
			const change = changeOf(settings(written).s, shown(value));
			if ('field' in change) change.field('x', place);
			return place.mock.calls;
		};
		expect(asked('word', 'word')).toEqual([[true]]);
		expect(asked(5, '5')).toEqual([[false]]);
		expect(asked(null, 'null')).toEqual([[false]]);
	});
});
