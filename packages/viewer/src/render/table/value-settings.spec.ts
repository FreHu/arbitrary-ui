import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { MessageArgs } from '@arbitrary-ui/core/i18n/message-args';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../menu';
import { valueSettings, type ValueField } from './value-settings';

const formatName = (format: MessageArgs['menu.formatName']['format']) =>
	t('menu.formatName', { format });

const field = (over: Partial<ValueField> = {}): ValueField => ({
	key: 'amount',
	own: undefined,
	sample: { value: 30, parent: { amount: 30 } },
	writtenSample: 30,
	format: { locale: 'en-US', timeZone: 'UTC' },
	numbers: true,
	money: false,
	set: vi.fn(),
	putBack: vi.fn(),
	...over
});

/** Lists the Format group's lines as the menu reads them: label, then its preview after a space. */
function formatLines(f: ValueField): string[] {
	const group = valueSettings(f).find(
		(i): i is Extract<MenuItem, { group: string }> =>
			'group' in i && i.group === t('menu.format')
	);
	if (!group) throw new Error('no Format group');
	return group.items.flatMap((i) =>
		'label' in i
			? [[i.label, 'note' in i && i.note].filter(Boolean).join(' ')]
			: []
	);
}

describe('the Format group', () => {
	it('lists the formats that can show the value, each previewing it so', () => {
		const lines = formatLines(field());
		expect(lines).toContain(`${formatName('percent')} 30%`);
		expect(lines).toContain(`${formatName('bytes')} 30 B`);
		expect(lines.some((l) => l.startsWith(formatName('email')))).toBe(false);
	});

	it('keeps the current format listed though it can’t show the value, so it can be taken off', () => {
		const own: FieldOptions = { format: 'email' };
		expect(formatLines(field({ own }))).toContain(formatName('email'));
	});

	it('lists every format, without previews, where no value is filled', () => {
		const lines = formatLines(field({ sample: undefined }));
		expect(lines).toContain(formatName('email'));
		expect(lines).toContain(formatName('percent'));
	});

	it.each([
		['visits', 30, {}, 'number', 'values'],
		['placed', '2026-03-01', {}, 'date', 'values'],
		['note', 'hello there', {}, 'text', 'values'],
		['price_usd', 30, {}, 'money', 'name'],
		['wait_ms', 30, {}, 'duration', 'name'],
		['created_at', 1_772_359_200, {}, 'date', 'name'],
		['load', 30, { own: { sourceUnit: 'ms' } }, 'duration', 'unit'],
		['load', 30, { own: { currency: 'EUR' } }, 'money', 'currency'],
		[
			'amount',
			30,
			{ sample: { value: 30, parent: { amount: 30, currency: 'EUR' } } },
			'money',
			'currencyBeside'
		]
	] as const)(
		'its default says what made %s %s so: %j',
		(key, value, over, kind, from) => {
			const sample = { value, parent: { [key]: value } };
			const [first] = formatLines(field({ key, sample, ...over }));
			expect(first).toBe(
				t('menu.formatFrom', { kind: t('value.fieldKind', { kind }), from })
			);
		}
	);

	it('cuts a long preview to one short line', () => {
		const text = 'word '.repeat(30);
		const lines = formatLines(
			field({
				key: 'note',
				sample: { value: text, parent: { note: text } },
				writtenSample: text,
				numbers: false
			})
		);
		const code = lines.find((l) => l.startsWith(formatName('code')))!;
		expect(code.length).toBeLessThanOrEqual(formatName('code').length + 41);
		expect(code.endsWith('…')).toBe(true);
	});
});

describe('money that states its currency', () => {
	const price = { amount: '24.90', currencyCode: 'EUR' };
	const money = field({
		key: 'price',
		sample: { value: price, parent: { price } },
		writtenSample: undefined,
		money: true
	});
	const groupOf = (name: string) =>
		valueSettings(money).find(
			(i): i is Extract<MenuItem, { group: string }> =>
				'group' in i && i.group === name
		);

	it('reads as Money under Auto, and offers no other format', () => {
		expect(formatLines(money)).toEqual([
			t('menu.formatFrom', {
				kind: t('value.fieldKind', { kind: 'money' }),
				from: 'values'
			})
		]);
		expect(t('value.fieldKind', { kind: 'money' })).toBe(formatName('money'));
	});

	it('offers its decimals alone: the value states its currency and scale', () => {
		const labels = groupOf(t('menu.number'))!.items.map(
			(i) => 'label' in i && i.label
		);
		expect(labels).toEqual([t('menu.decimals')]);
	});
});

describe('what the file has and what shows, in one group', () => {
	type Group = Extract<MenuItem, { group: string }>;
	const groupsOf = (f: ValueField) =>
		valueSettings(f).filter((i): i is Group => 'group' in i);
	const named = (f: ValueField, name: string) =>
		groupsOf(f).find((g) => g.group === name);
	/** Lists a group's lines, its two headings among them. */
	const linesOf = (g: Group | undefined) =>
		g?.items.map((i) => {
			if ('heading' in i) return `# ${i.heading}`;
			return 'label' in i ? i.label : '';
		});
	const inFile = `# ${t('columnSettings.inFile')}`;
	const shownAs = `# ${t('columnSettings.shownAs')}`;

	it('Number: how it is written in the file, then its decimals', () => {
		expect(linesOf(named(field({ fromText: true }), t('menu.number')))).toEqual(
			[
				inFile,
				t('menu.decimalSeparator'),
				t('menu.numberScale'),
				shownAs,
				t('menu.decimals')
			]
		);
	});

	it('Number: its scale is a factor, which no word can be misread for', () => {
		const scale = named(field(), t('menu.number'))?.items.find(
			(i) => 'options' in i && i.label === t('menu.numberScale')
		);
		expect(
			scale && 'options' in scale && scale.options.map((o) => o.label)
		).toEqual([t('menu.numberScaleAuto'), '÷100', '×1,000', '×1,000,000']);
	});

	it('Unit: the unit in the file', () => {
		const unit = named(field({ key: 'load' }), t('menu.unit'));
		expect(linesOf(unit)?.slice(0, 2)).toEqual([inFile, t('menu.unitNone')]);
		expect(unit?.asks).toBeUndefined();
	});

	it.each([
		['none, for a count', { key: 'visits' }, t('menu.unitNone')],
		[
			'the one its name states',
			{ key: 'weight_kg' },
			t('menu.unitFrom', { unit: 'kg', from: 'name' })
		],
		[
			'the one of a time',
			{ key: 'wait_ms' },
			t('menu.unitFrom', { unit: 'ms', from: 'name' })
		],
		[
			'none, where a format of numbers takes it off',
			{ key: 'weight_kg', own: { format: 'number' as const } },
			t('menu.unitNone')
		],
		[
			'the field beside it',
			{ key: 'value', unitField: 'unit' },
			t('menu.unitBeside', { field: 'unit' })
		],
		[
			'percent, as the values say',
			{
				key: 'growth_percent',
				own: {
					sourceUnit: 'percent' as const,
					settledBy: { sourceUnit: 'values' as const }
				}
			},
			t('menu.unitFrom', { unit: t('menu.unitPercent'), from: 'values' })
		],
		[
			'seconds, as the name beside other times says',
			{
				key: 'pause_s',
				own: {
					format: 'duration' as const,
					sourceUnit: 's' as const,
					settledBy: { format: 'name' as const, sourceUnit: 'name' as const }
				}
			},
			t('menu.unitFrom', { unit: 's', from: 'name' })
		]
	])('Unit is by default %s', (_, over, label) => {
		const unit = named(field(over), t('menu.unit'));
		expect(linesOf(unit)?.[1]).toBe(label);
	});

	it('shows what the app settled as its default, not as a pick', () => {
		const own: FieldOptions = {
			format: 'duration',
			sourceUnit: 's',
			settledBy: { format: 'name', sourceUnit: 'name' }
		};
		const pause = field({ key: 'pause_s', own });
		const ticked = (name: string) =>
			named(pause, name)?.items.flatMap((i) =>
				'onclick' in i && i.checked ? [i.label] : []
			);
		expect(ticked(t('menu.unit'))).toEqual([
			t('menu.unitFrom', { unit: 's', from: 'name' })
		]);
		expect(ticked(t('menu.format'))).toEqual([
			t('menu.formatFrom', {
				kind: t('value.fieldKind', { kind: 'duration' }),
				from: 'name'
			})
		]);
		expect(named(pause, t('menu.unit'))?.asks).toBeUndefined();
	});

	it('a percentage offers its two scales alone', () => {
		const own: FieldOptions = {
			sourceUnit: 'percent',
			settledBy: { sourceUnit: 'values' }
		};
		const unit = named(field({ key: 'growth_percent', own }), t('menu.unit'));
		expect(linesOf(unit)?.slice(2)).toEqual([
			t('menu.unitKind', { kind: 'share' })
		]);
	});

	it('Unit asks where the name leaves it open, and offers what it can be', () => {
		const wait = { key: 'duration', sample: { value: 5, parent: {} } };
		for (const own of [undefined, { sourceUnit: 's' as const }]) {
			const unit = named(field({ ...wait, own }), t('menu.unit'));
			expect(unit?.asks).toBe(t('columnSettings.unitNotStated'));
			expect(linesOf(unit)).toEqual([
				inFile,
				t('menu.unitKind', { kind: 'time' })
			]);
		}
	});

	it('Dates: the zone they were written in, then how they show', () => {
		const at = field({
			key: 'started',
			sample: { value: '2026-03-01T10:00:00', parent: {} },
			numbers: false,
			dates: { current: 'auto', set: vi.fn() }
		});
		const dates = named(at, t('menu.dates'));
		expect(linesOf(dates)).toEqual([
			inFile,
			t('menu.writtenInZone'),
			shownAs,
			t('menu.dateStyle')
		]);
		expect(dates?.asks).toBe(t('columnSettings.zoneNotStated'));
	});

	it('no line of a group stands outside it', () => {
		const loose = valueSettings(field({ fromText: true })).filter(
			(i) => !('group' in i)
		);
		expect(loose).toEqual([]);
	});
});
