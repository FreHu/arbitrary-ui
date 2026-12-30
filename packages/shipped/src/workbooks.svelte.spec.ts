// Draws what the viewer shows of workbooks beyond one sheet's table: two compared, and the rows a query finds.
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import {
	book,
	type Cell
} from '@arbitrary-ui/spreadsheets/infer/shown-testing';
import {
	buildXlsx,
	numberCell,
	textCell
} from '@arbitrary-ui/spreadsheets/infer/xlsx-build';
import { reportOf } from '@arbitrary-ui/viewer/report';
import { loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	notShownWarnings,
	SHOWN
} from '@arbitrary-ui/core/input/file-warnings';
import FileWarnings from '@arbitrary-ui/viewer/render/FileWarnings.svelte';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { manyNotShown } from './warning-samples-testing';
import { render } from 'vitest-browser-svelte';
import './install';
import './layout.css';

const FORMAT = { locale: 'en-US', timeZone: 'UTC' };
const read = (cells: Cell[][], name: string, hidden?: number[]) =>
	readFile(new File([book({ S: cells }, { S: { hiddenRows: hidden } })], name));

/** Lists the texts of the table's rows with a cell that differs. */
const differing = () =>
	[...document.querySelectorAll('.au-table tr.au-row')]
		.filter((r) => r.querySelector('.au-td.au-diff'))
		.map((r) =>
			[...r.querySelectorAll('.au-td')].map((c) =>
				c.textContent.replace(/\s+/g, ' ').trim()
			)
		);

/** Shows workbooks as files opened together are. */
function renderCompared(reads: Awaited<ReturnType<typeof readFile>>[]) {
	const c = openTogether(
		reads.map((r) => ({
			name: r.name,
			text: r.decoded.text,
			auiOptions: r.auiOptions,
			fromBytes: true,
			notShown: r.leftOut
		}))
	);
	return render(Preview, {
		value: parseJson(c.text),
		auiOptions: c.optionsIn('en'),
		schemaOptions: c.statedIn('en'),
		rulesFrom: c.rules,
		format: FORMAT
	});
}

describe('two workbooks compared', () => {
	it('show each cell in its own format, tell apart two that look alike, and mark what was hidden', async () => {
		const sheet = (
			sales: number,
			margin: number,
			costs: number,
			hours: number
		) =>
			[
				['Contoso results'],
				[''],
				['Sales', [sales, '#,##0,']],
				['Margin', [margin, '0.0%']],
				['Costs', [costs, '(#,##0);(#,##0)']],
				['Hours', [hours, '[h]:mm']],
				['Bonus', [1, '0.0%']]
			] satisfies Cell[][];
		const reads = await Promise.all([
			read(sheet(12345, 0.041, 30, 2), 'a.xlsx', [7]),
			read(sheet(12346, 0.067, 40, 2.0001), 'b.xlsx', [7])
		]);
		await renderCompared(reads);
		await expect
			.poll(() => differing().map((r) => r.slice(-2)))
			.toEqual([
				['12 · 12,345', '12 · 12,346'],
				['4.1%', '6.7%'],
				['30', '40'],
				['48:00 · PT48H', '48:00 · PT48H8.64S']
			]);
		const notices = [...document.querySelectorAll('.au-left-out')].map((n) =>
			n.textContent.trim()
		);
		expect(notices).toEqual([
			'a.xlsx: Hidden in Excel, shown here: 1 row.',
			'b.xlsx: Hidden in Excel, shown here: 1 row.'
		]);
	});
});

describe('a workbook saved without the results of its formulas', () => {
	const f = (ref: string, formula: string) =>
		`<c r="${ref}"><f>${formula}</f><v></v></c>`;
	const orders = (second = 'B3*10', name = 'orders.xlsx') =>
		readFile(
			new File(
				[
					buildXlsx([
						{
							name: 'S',
							rows: [
								textCell('A1', 'item')
									+ textCell('B1', 'qty')
									+ textCell('C1', 'total'),
								textCell('A2', 'Desk')
									+ numberCell('B2', '1')
									+ f('C2', 'B2*10'),
								textCell('A3', 'Chair')
									+ numberCell('B3', '2')
									+ f('C3', second)
							]
								.map((cells, i) => `<row r="${i + 1}">${cells}</row>`)
								.join('')
						}
					])
				],
				name
			)
		);
	const SUMMED = { total: { aggregate: 'sum' as const } };

	it('shows the column with its formulas, dimmed, and a total of none', async () => {
		const { value, auiOptions } = await orders();
		await render(Preview, {
			value,
			auiOptions: SUMMED,
			schemaOptions: auiOptions,
			format: FORMAT
		});
		const cells = () =>
			[...document.querySelectorAll('.au-td[data-key="total"] .au-null')].map(
				(c) => c.textContent.trim()
			);
		await expect.poll(cells).toEqual(['=B2*10', '=B3*10']);
		expect(document.querySelector('.au-table tfoot')?.textContent).toContain(
			'—'
		);
	});

	it('shows both formulas where two such workbooks differ, side by side and as one table', async () => {
		const reads = await Promise.all([orders(), orders('B3*20', 'new.xlsx')]);
		const formulas = () =>
			[...document.querySelectorAll('.au-table .au-null')].map((c) =>
				c.textContent.trim()
			);
		const { rerender } = await renderCompared(reads);
		await expect
			.poll(() => differing().map((r) => r.slice(-2)))
			.toEqual([['=B3*10', '=B3*20']]);
		expect(formulas()).toEqual(expect.arrayContaining(['=B3*10', '=B3*20']));
		const [a, b] = reads.map((r) => (r.value as Record<string, unknown>).S);
		const [x, y] = reads.map((r) => r.auiOptions?.['$.S']);
		await rerender({
			value: { a, b },
			auiOptions: { $: { view: 'diff' } },
			schemaOptions: { '$.a': x!, '$.b': y! },
			rulesFrom: undefined
		});
		await expect.poll(() => differing().length).toBe(1);
		expect(differing()[0].join(' ')).toMatch(/=B3\*10.*=B3\*20/);
	});

	it('reports a total of none, and how many it leaves out', async () => {
		const { value, auiOptions } = await orders();
		const [table] = reportOf(value, SUMMED, FORMAT, auiOptions);
		expect(table.totals).toEqual([
			{
				column: 'total',
				label: 'total',
				aggregate: 'sum',
				value: null,
				text: '—',
				leftOut: 2
			}
		]);
	});
});

describe('a workbook with parts that are not shown', () => {
	it('lists the first of them, and the rest after a click', async () => {
		const file = await readFile(new File([manyNotShown()], 'sales.xlsx'));
		await render(FileWarnings, {
			warnings: notShownWarnings(file.leftOut, { locale: 'en-US' }),
			fold: SHOWN
		});
		const strip = () => document.querySelector('.au-not-shown')!;
		const listed = () =>
			[...strip().querySelectorAll('.place')].map((p) => p.textContent);
		const charts = (n: number) =>
			Array.from({ length: n }, (_, i) => `“Chart ${i + 1}” (a chart)`);
		await expect.poll(listed).toEqual(charts(5));
		expect(strip().textContent).toContain('Hidden in Excel');
		await page.getByRole('button', { name: '…and 2 more' }).click();
		await expect.poll(listed).toEqual([...charts(6), '2 comments']);
		expect(strip().querySelector('button')).toBeNull();
	});

	it('has no hidden character in our words where nothing can be shown, only in a name of the file’s own', async () => {
		onTestFinished(() => useLanguage('en'));
		await loadLanguage('cs');
		useLanguage('cs');
		const chart = (name: string) => ({
			name,
			rows: '',
			kind: 'chartsheet' as const
		});
		const file = await readFile(
			new File(
				[buildXlsx([chart('Tržby'), chart('Náklady\u00a02026')])],
				'grafy.xlsx'
			)
		);
		await render(Preview, { value: file.value, auiOptions: file.auiOptions });
		await expect.poll(() => document.body.textContent).toContain('Tržby');
		const marks = [...document.querySelectorAll('mark')];
		expect(marks).toHaveLength(1);
		marks[0].textContent = '[here]';
		expect(document.body.textContent).toContain('Náklady[here]2026');
	});
});

describe('two sheets of a workbook compared as tables', () => {
	it('show what a cell held before in its own format', async () => {
		const table = (rate: number, sales: number): Cell[][] => [
			['Item', 'Value'],
			['Sales', [sales, '#,##0,']],
			['Costs', [2000, '#,##0,']],
			['Rate', [rate, '0%']]
		];
		const r = await readFile(
			new File(
				[book({ May: table(0.1, 12345), June: table(0.4, 12346) })],
				'c.xlsx'
			)
		);
		await render(Preview, {
			value: r.value,
			schemaOptions: r.auiOptions,
			auiOptions: { $: { view: 'diff' } },
			format: FORMAT
		});
		await expect
			.poll(() => differing().map((x) => x.at(-1)))
			.toEqual(['12 · 12,345 12 · 12,346 +1', '10% 40% +30%']);
	});
});

describe('rows a query takes out of a sheet', () => {
	it('keep the look of their columns, and leave the sheet as it was', async () => {
		const r = await read(
			[
				['Dept', 'Sales', 'Post'],
				...['Ops', 'HR', 'Ops'].map((d, i): Cell[] => [
					d,
					[(i + 1) * 1e6, '#,##0,,'],
					[2108 + i, '00000']
				])
			],
			'd.xlsx'
		);
		const props = {
			value: r.value,
			schemaOptions: r.auiOptions,
			format: FORMAT
		};
		const texts = () =>
			[...document.querySelectorAll('.au-table tbody tr.au-row')].map((x) =>
				[...x.querySelectorAll('.au-td[data-key]')].map((c) =>
					c.textContent.trim()
				)
			);
		const shown = await render(Preview, {
			...props,
			auiOptions: { $: { select: '$.S[?@.Dept=="Ops"]' } }
		});
		await expect.poll(texts).toEqual([
			['Ops', '1', '02108'],
			['Ops', '3', '02110']
		]);
		await shown.rerender({ ...props, auiOptions: {} });
		await expect.poll(() => texts().length).toBe(3);
		expect(texts()[1]).toEqual(['HR', '2', '02109']);
	});
});
