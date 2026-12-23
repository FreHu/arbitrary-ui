// The viewer's preview page reads a file here, with every plugin: a workbook among them.
import { describe, expect, it } from 'vitest';
import {
	besideShown,
	docShown
} from '@arbitrary-ui/viewer/preview-page/doc-shown';
import workbookUrl from '../../spreadsheets/src/examples/tables/excel-workbook.xlsx?inline';
import './install-core';

/** Reads the workbook's bytes. */
const workbook = () =>
	Uint8Array.from(atob(workbookUrl.split(',')[1]), (c) => c.charCodeAt(0));

const shown = (
	name = 'orders.json',
	text: string | Uint8Array<ArrayBuffer> = '[{"id": 1}]',
	beside = {}
) => docShown({ name, text }, beside, 'en');

describe('besideShown', () => {
	const problems = (beside: object) =>
		besideShown('orders.json', beside, 'en').problems.map((p) => p.name);

	it('names a schema that isn’t JSON where it was read, as the data’s "$schema" points', () => {
		expect(
			problems({ schema: '{ nope', schemaPath: 'schemas/orders.json' })
		).toEqual(['schemas/orders.json']);
	});

	it('names it beside the data when the host read it there', () => {
		expect(problems({ schema: '{ nope' })).toEqual(['orders.schema.json']);
	});
});

describe('docShown', () => {
	it('shows one file’s text with its aui file, and says what the files beside it say wrong', async () => {
		const s = await shown(undefined, undefined, {
			auiText: '{ "id": { "pinned": "sideways" } }'
		});
		expect(s.doc).toMatchObject({ text: '[{"id": 1}]', name: 'orders.json' });
		expect(s.problems.map((f) => f.name)).toEqual(['orders.aui.json']);
	});

	it('decodes bytes sent as they are on disk', async () => {
		const s = await shown(undefined, new TextEncoder().encode('{"a": "č"}'));
		expect(s.doc?.text).toBe('{"a": "č"}');
	});

	it('selects an Alt+click’s range in the file; with no range, nothing', async () => {
		const s = await shown();
		expect(s.sourceOf({ start: 2, end: 9 }, [0, 'id'])).toEqual({
			start: 2,
			end: 9
		});
		expect(s.sourceOf(undefined, [0, 'id'])).toBeUndefined();
	});

	it('opens a workbook named .csv as the workbook it is, and selects nothing in its bytes', async () => {
		const s = await shown('export.csv', workbook());
		expect(s.doc?.text).toBe('');
		expect(Object.keys(s.doc?.value as object)).toContain('Orders');
		const path = ['Orders', 0, 'Amount'];
		expect(s.sourceOf({ start: 2, end: 9 }, path)).toEqual({ reveal: path });
	});

	it('shows a file its format can’t read as what is wrong with it', async () => {
		const s = await shown('book.xlsx', new Uint8Array([1, 2, 3]));
		expect(s.doc?.value).toMatchObject({ file: 'book.xlsx', format: 'XLSX' });
		// Nothing is exported of it.
		expect(s.doc?.readError).toBeTruthy();
		expect(s.unreadable).toBeUndefined();
	});
});
