// A table's state built without drawing it: its columns' options as shown, what the reader's choices
// do to them, and the rows its filters keep. TableView.svelte.spec.ts draws the same.
import { describe, expect, it } from 'vitest';
import type { AuiOptions, FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import {
	choiceEdits,
	shownOptions,
	ViewChoices
} from '../../document/view-choices.svelte';
import { settingsApart, TableState } from './table-state.svelte';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

/**
 * Builds the state of a table of `data` at the document's root, under `auiOptions` with the reader's
 * choices laid over them, as Preview lays them.
 */
function tableOf(
	data: Record<string, unknown>[],
	auiOptions: AuiOptions = {},
	o: { scope?: string; choices?: ViewChoices } = {}
) {
	const rows: Row[] = data.map((cells, key) => ({ key, cells }));
	const choices = o.choices ?? new ViewChoices();
	const settings = {
		...settingsApart({ auiOptions, format: FORMAT, ids: new Map() }),
		choices,
		get auiOptions() {
			return shownOptions(
				auiOptions,
				choiceEdits(choices.list, { auiOptions })
			);
		}
	};
	return new TableState({
		rows: () => rows,
		columns: () => Object.keys(data[0]).map(columnKey),
		options: (): FieldOptions | undefined => settings.auiOptions.$,
		path: () => [],
		settings,
		scope: o.scope
	});
}

describe('a table’s columns as shown', () => {
	it('settle a percent column on 0–100 by one value above 1', () => {
		const t = tableOf([
			{ host: 'a', cpuPercent: 0.4 },
			{ host: 'b', cpuPercent: 3 }
		]);
		expect(t.columns.columnOptions.get('cpuPercent')).toMatchObject({
			sourceUnit: 'percent'
		});
		expect(t.columns.formatted(columnKey('cpuPercent'), 0.4).text).toBe('0.4%');
	});

	it('read a computed span of two dates as a duration from milliseconds', () => {
		const t = tableOf(
			[
				{ start: '2026-01-01T10:00:00Z', end: '2026-01-01T11:30:00Z' },
				{ start: '2026-01-02T08:00:00Z', end: '2026-01-02T08:45:00Z' }
			],
			{ $: { compute: { took: 'end - start' } } }
		);
		expect(t.columns.columnOptions.get('took')).toMatchObject({
			format: 'duration',
			sourceUnit: 'ms'
		});
	});

	it('head a computed column with its name as written, a label over it winning', () => {
		const t = tableOf([{ lineCount: 2 }, { lineCount: 5 }], {
			$: {
				compute: {
					'Lines of several': 'lineCount * 2',
					'items in total': 'lineCount + 1',
					'not yet right': 'lineCount +'
				}
			},
			'items in total': { label: 'Items' }
		});
		const label = (c: string) => t.columns.labelOf(columnKey(c));
		expect(label('Lines of several')).toBe('Lines of several');
		expect(label('items in total')).toBe('Items');
		expect(label('not yet right')).toBe('not yet right');
		// An ordinary key still reads as a name.
		expect(label('lineCount')).toBe('Line Count');
	});

	it('start without a column empty in every item', () => {
		const t = tableOf([
			{ id: 1, note: null },
			{ id: 2, note: null }
		]);
		expect(t.columns.columns).toEqual(['id']);
	});
});

describe('the reader’s choices in a table', () => {
	const data = [
		{ id: 1, status: 'paid', amount: 10 },
		{ id: 2, status: 'refunded', amount: 15 }
	];

	it('hide a column and become an edit Save view writes', () => {
		const choices = new ViewChoices();
		const t = tableOf(data, {}, { choices });
		t.columns.setColumnOption(columnKey('status'), 'hidden', true);
		expect(t.columns.columns).toEqual(['id', 'amount']);
		expect(choices.list).toMatchObject([{ option: 'hidden', value: true }]);
	});

	it('stay apart in a grouped table, whose options aren’t the document’s to write', () => {
		const choices = new ViewChoices();
		const t = tableOf(data, {}, { choices, scope: 'grouped' });
		t.columns.setColumnOption(columnKey('status'), 'hidden', true);
		expect(t.columns.columns).toEqual(['id', 'amount']);
		expect(choices.list).toEqual([]);
	});
});

describe('the rows a table shows', () => {
	it('are those its options’ filters keep, and its totals count them alone', () => {
		const t = tableOf(
			[
				{ city: 'Brno', visits: 3 },
				{ city: 'Vienna', visits: 40 },
				{ city: 'Brno', visits: 4 }
			],
			{ city: { filter: ['Brno'] }, visits: { aggregate: 'max' } }
		);
		expect(t.rows.filtered).toHaveLength(2);
		expect(t.rows.totals?.[1]).toMatchObject({ fn: 'max', text: '4' });
	});

	it('are sorted by a column `columns` leaves out, a computed one too', () => {
		const t = tableOf(
			[
				{ test: 'a', status: 'passed', took: 3 },
				{ test: 'b', status: 'failed', took: 1 },
				{ test: 'c', status: 'passed', took: 2 }
			],
			{
				$: {
					compute: { rank: "status == 'failed' ? 0 : 1" },
					columns: [columnKey('test'), columnKey('status')],
					sort: [
						{ by: columnKey('rank'), dir: 'asc' },
						{ by: columnKey('took'), dir: 'desc' }
					]
				}
			}
		);
		expect(t.rows.sorted.map((r) => r.cells.test)).toEqual(['b', 'a', 'c']);
		t.rows.dispose();
	});
});
