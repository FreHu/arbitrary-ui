// What the page says of an aui file that names a column or a field the data doesn't have.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { keysSet } from '@arbitrary-ui/core/infer/column-names';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { show } from '../table-testing';

const sales = [
	{ region: 'EU', item: 'A', amount: 10 },
	{ region: 'EU', item: 'B', amount: 20 },
	{ region: 'US', item: 'C', amount: 30 }
];
const said = (selector: string) =>
	[...document.querySelectorAll(selector)].map((e) => e.textContent?.trim());
const chips = () => said('.chip.problem');
/** Shows `value` with an aui file, which is its own (`own`) or a folder's. */
const open = (value: unknown, aui: object, own = true) => {
	const { auiOptions } = parseAui(JSON.stringify(aui));
	return show(value, auiOptions, undefined, {
		ownKeys: own ? keysSet([auiOptions]) : {}
	});
};

describe('a chart of a column the table doesn’t have', () => {
	const aui = {
		$: { groupBy: 'region', chart: 'bar', measure: 'amuont' }
	};

	it('says so in the chart’s place, and draws no count', async () => {
		await open(sales, aui);
		await expect
			.poll(() => said('.au-no-measure'))
			.toEqual([t('chart.measureNoColumn', { column: 'amuont' })]);
		expect(document.querySelector('.au-bar-chart')).toBeNull();
		expect(chips()).toEqual([
			t('table.optionNoColumnHint', {
				option: 'measure',
				name: 'amuont',
				suggestion: 'amount'
			})
		]);
	});

	it('says so to whoever only reads the page too', async () => {
		await open(sales, aui, false);
		await expect
			.poll(() => said('.au-no-measure'))
			.toEqual([t('chart.measureNoColumn', { column: 'amuont' })]);
		expect(chips()).toEqual([]);
	});

	it('says that a column holds no numbers', async () => {
		await open(sales, {
			$: { groupBy: 'region', chart: 'pie', measure: 'item' }
		});
		await expect
			.poll(() => said('.au-no-measure'))
			.toEqual([t('chart.measureNoNumbers', { column: 'Item' })]);
	});

	it('adds up a column that is hidden', async () => {
		await open(sales, {
			$: { groupBy: 'region', chart: 'bar', measure: 'amount' },
			amount: { hidden: true }
		});
		await expect
			.poll(() => document.querySelector('.au-table-block')?.textContent)
			.toContain('∑ Amount by region');
		expect(said('.au-no-measure')).toEqual([]);
	});
});

describe('an option that names a column the table doesn’t have', () => {
	it('is said above the table, also of a small one', async () => {
		await open(sales, { $: { sort: [{ by: 'nope', dir: 'asc' }] } });
		await expect
			.poll(chips)
			.toEqual([t('table.optionNoColumn', { option: 'sort', name: 'nope' })]);
	});

	it('is left alone in a folder’s aui file', async () => {
		const sort = { $: { sort: [{ by: 'nope', dir: 'asc' }] } };
		await open(sales, sort, false);
		expect(chips()).toEqual([]);
	});
});

describe('a key that names nothing', () => {
	it('is said above the document, with the closest field', async () => {
		await open(sales, { amuont: { aggregate: 'sum' } });
		await expect
			.poll(() => said('.au-key-unused'))
			.toEqual([
				t('aui.keyUnusedHint', { pattern: 'amuont', suggestion: 'amount' })
			]);
	});

	it('is not a column the file states, as a Serilog log’s level', async () => {
		const log = parseResponse(
			'{"@t":"2026-10-12T04:20:58Z","@mt":"Order {Id}","Id":1}\n{"@t":"2026-10-12T04:20:59Z","@mt":"Failed","@l":"Error"}\n',
			'app.clef'
		);
		const aui = { level: { label: 'Severity' }, levle: { label: 'Rank' } };
		const { auiOptions } = parseAui(JSON.stringify(aui));
		await show(log.value, auiOptions, undefined, {
			ownKeys: keysSet([auiOptions]),
			schemaOptions: log.comments
		});
		await expect
			.poll(() => said('.au-key-unused'))
			.toEqual([
				t('aui.keyUnusedHint', { pattern: 'levle', suggestion: 'level' })
			]);
	});
});

describe('a formula that reads a field no list has', () => {
	it('is said above the table, with the closest field', async () => {
		await open(
			[1, 2, 3].map((id) => ({ id, lines: [{ price: id }] })),
			{ $: { compute: { total: 'sum(lines[].prce)' } } }
		);
		await expect.poll(chips).toHaveLength(1);
		expect(chips()[0]).toContain('lines[].price');
	});
});
