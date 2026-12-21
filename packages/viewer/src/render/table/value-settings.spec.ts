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
			t('menu.formatAutoKind', {
				kind: t('value.fieldKind', { kind: 'money' })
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
