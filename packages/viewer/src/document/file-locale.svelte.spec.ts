// The locale a file writes its numbers and dates in: told where a cell
// doesn't fit, and kept to when a cell is changed.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { render } from 'vitest-browser-svelte';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import '../render/layout.css';
import {
	bodyRows,
	heading,
	openSettings,
	openPanelGroup,
	panelClick,
	table
} from '../render/table-testing';
import Viewer from '../Viewer.svelte';
import { viewerDoc as doc } from './doc-testing';
import { editing } from './value-edits-testing';
import { ViewStatus } from './view-status.svelte';

const GERMAN =
	'day;amount;paid\n01.02.2024;1.420,50;ja\n02.02.2024;2.305,00;nein\n15.03.2024;9.50;ja\n16.03.2024;12,00;ja\n';

/** Shows `text` with the View button a host draws; the edits Save view would write, read when asked. */
async function show(text: string, name: string, auiOptions: AuiOptions = {}) {
	let edits: AuiEdit[] = [];
	const status = new ViewStatus();
	await page.viewport(1400, 1000);
	await render(Viewer, {
		doc: doc(text, {
			name,
			auiOptions,
			savesView: true,
			saveView: (changed) => (edits = changed)
		}),
		host: { viewStatus: status }
	});
	await expect.poll(() => bodyRows().length).toBeGreaterThan(0);
	return { edits: () => edits, status };
}

const cells = (key: string) =>
	[...table().querySelectorAll(`tbody .au-td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);

const strip = () => document.querySelector('.au-unread')?.textContent ?? '';

describe('the file’s locale', () => {
	it('is stated, reads the file again at once, and is saved', async () => {
		const { edits, status } = await show(GERMAN, 'sales.csv');
		expect(strip()).toBe('');
		status.fileLocale!.set('de-DE');
		await expect
			.poll(() => cells('amount'))
			.toEqual(['1,420.5', '2,305', '9.50', '12']);
		expect(cells('day')[0]).toBe('Feb 1, 2024');
		await expect
			.poll(edits)
			.toEqual([{ pattern: '$', option: 'sourceLocale', value: 'de-DE' }]);
		expect(strip()).toContain('German (Germany)');
		expect(strip()).toContain('amount: 9.50');
		status.fileLocale!.set(undefined);
		await expect.poll(strip).toBe('');
	});

	it('stated in the aui file is taken off', async () => {
		const { edits, status } = await show(GERMAN, 'sales.csv', {
			$: { sourceLocale: 'de-DE' }
		});
		expect(strip()).toContain('amount: 9.50');
		status.fileLocale!.set(undefined);
		await expect.poll(strip).toBe('');
		await expect
			.poll(edits)
			.toEqual([{ pattern: '$', option: 'sourceLocale', value: undefined }]);
	});

	it('leaves what an aui file names by the text in the file working', async () => {
		const { status } = await show(GERMAN, 'sales.csv', {
			paid: { filter: ['ja'], values: { ja: 'Bezahlt' }, format: 'chip' }
		});
		const chips = () =>
			[...table().querySelectorAll('tbody .au-chip')].map((c) =>
				c.textContent?.trim()
			);
		const paid = ['Bezahlt', 'Bezahlt', 'Bezahlt'];
		await expect.poll(chips).toEqual(paid);
		status.fileLocale!.set('de-DE');
		await expect.poll(() => cells('day')[0]).toBe('Feb 1, 2024');
		expect(chips()).toEqual(paid);
	});
});

it('a column’s decimal separator is set in its settings', async () => {
	const { edits } = await show('name;w\na;1.420\nb;2.305\nc;3.100\n', 'w.csv');
	expect(cells('w')).toEqual(['1.420', '2.305', '3.100']);
	expect(strip()).toContain('w: 1.420 (3 values)');
	await openSettings(heading('W'));
	await openPanelGroup(t('menu.number'));
	await panelClick(',');
	await expect.poll(() => cells('w')).toEqual(['1,420', '2,305', '3,100']);
	await expect
		.poll(edits)
		.toEqual([
			{ pattern: '$[].w', option: 'sourceDecimalSeparator', value: ',' }
		]);
});

describe('a change of a cell', () => {
	/** Types `to` into the cell of `key` in row `row`. */
	async function type(row: number, key: string, to: string) {
		await expect.poll(() => bodyRows().length).toBeGreaterThan(row);
		const td = bodyRows()[row].querySelector(`.au-td[data-key="${key}"]`)!;
		await userEvent.dblClick(td);
		await expect.poll(() => document.activeElement?.tagName).toBe('TEXTAREA');
		await userEvent.keyboard(`{Control>}a{/Control}${to}{Enter}`);
	}
	const german = { auiOptions: { $: { sourceLocale: 'de-DE' } } };

	it('is written the way the locale reads it back', async () => {
		const { host } = editing(
			'n;v\n1;1.420\n2;950\n3;12,5\n',
			'a.csv',
			true,
			german
		);
		await type(0, 'v', '2300.5');
		await expect.poll(() => host.text).toContain('1;2.300,5\n');
		await type(1, 'v', '950.25');
		await expect.poll(() => host.text).toContain('2;950,25\n');
		await expect.poll(() => cells('v')).toEqual(['2,300.5', '950.25', '12.5']);
	});

	it('of a text in JSON keeps the locale’s spelling, of a number JSON’s', async () => {
		const { host } = editing(
			'[{"a":"1.420","b":1.5},{"a":"2.305","b":2}]',
			'a.json',
			true,
			german
		);
		await type(0, 'a', '1500');
		await expect.poll(() => host.text).toContain('"a":"1.500"');
		await type(0, 'b', '2.75');
		await expect.poll(() => host.text).toContain('"b":2.75');
	});
});
