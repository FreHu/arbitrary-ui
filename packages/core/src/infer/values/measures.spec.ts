import { describe, expect, it } from 'vitest';
import { parseAui, resolveOptions } from '../aui';
import type { FieldOptions } from '../aui-options';
import { columnType } from '../column-type';
import { computeColumns } from '../formula/table';
import { columnKey, type Row } from '../shape';
import { formatValue } from '../values';
import { MEASURE_UNITS, statedUnitId } from './measures';
import { unitKind } from './unit-table';

const shown = (key: string, v: unknown, own: FieldOptions, parent?: unknown) =>
	formatValue(key, v, parent, { locale: 'en-US', timeZone: 'UTC' }, own).text;

describe('a unit of measure an option states', () => {
	it('shows after the number, for every one the option takes', () => {
		for (const sourceUnit of MEASURE_UNITS)
			expect(shown('load', 5, { sourceUnit }), sourceUnit).toMatch(/^5 ?\D/);
	});

	it.each([
		['load', 5, 'kg', '5 kg'],
		['weight_kg', 5, 'lb', '5 lb'],
		['price', 5, 'kg', '5 kg'],
		['created_at', 5, 'm', '5 m'],
		['liefer_kw', 23, 'l', '23 L'],
		['temp', 20, '°C', '20°C'],
		['load', '5', 'kg', '5 kg']
	] as [string, unknown, FieldOptions['sourceUnit'], string][])(
		'wins over what the name says: %s %s in %s',
		(key, v, sourceUnit, text) => {
			expect(shown(key, v, { sourceUnit })).toBe(text);
			expect(shown(key, v, { sourceUnit }, { currency: 'EUR' })).toBe(text);
		}
	);

	it('stays with a format of numbers and its decimals', () => {
		const own: FieldOptions = { sourceUnit: 'kg', format: 'number' };
		expect(shown('load', 5, own)).toBe('5 kg');
		expect(shown('load', 5, { ...own, decimals: 2 })).toBe('5.00 kg');
	});

	it('has a size, or none on purpose', () => {
		const without = MEASURE_UNITS.filter((u) => !unitKind(statedUnitId(u)));
		// At sea it is a mile.
		expect(without).toEqual(['nm']);
	});

	it('is read from the aui file, with either letter for micro', () => {
		const read = (sourceUnit: string) =>
			parseAui(JSON.stringify({ x: { sourceUnit } }));
		expect(read('kg').auiOptions.x).toEqual({ sourceUnit: 'kg' });
		expect(read('\u03bcm').auiOptions.x).toEqual({ sourceUnit: '\u00b5m' });
		expect(read('KG').errors).toHaveLength(1);
	});
});

describe('a formula over columns whose options state a unit', () => {
	const rows: Row[] = [{ key: 0, cells: { box: 5, bag: 7, plain: 2 } }];
	const own: Record<string, FieldOptions> = {
		box: { sourceUnit: 'kg' },
		bag: { sourceUnit: 'lb' }
	};
	const column = (formula: string, mine?: FieldOptions) => {
		const done = computeColumns(
			rows,
			['box', 'bag', 'plain'].map(columnKey),
			{ x: formula },
			(c) => (c === 'x' ? mine : own[c])
		);
		return {
			value: done.rows[0].cells.x,
			options: done.types.get('x')!.options
		};
	};
	it.each([
		['box + bag', 8.17514659, 'kg'],
		['bag + bag', 14, 'lb'],
		['bag * 2', 14, 'lb']
	])('%s', (formula, value, sourceUnit) => {
		expect(column(formula)).toMatchObject({ value, options: { sourceUnit } });
	});
	it('gives its result in the unit its own options name', () => {
		expect(column('box + box', { sourceUnit: 'g' }).value).toBe(10_000);
	});
	it('names it for the column', () => {
		expect(columnType(rows, 'box', own.box).unit).toBe('kilogram');
	});
	it('is found under a path', () => {
		const { auiOptions } = parseAui('{"$[].box":{"sourceUnit":"kg"}}');
		expect(resolveOptions(auiOptions, [0, 'box'])).toMatchObject({
			sourceUnit: 'kg'
		});
	});
});
