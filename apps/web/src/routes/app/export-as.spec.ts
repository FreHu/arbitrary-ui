import { describe, expect, it } from 'vitest';
import {
	copiedAs,
	copyWithAddedFields
} from '@arbitrary-ui/core/infer/data-copy';
import '@arbitrary-ui/shipped/install-core';
import { readDocument } from '@arbitrary-ui/viewer/source';
import {
	EXPORT_AS,
	exportAllowed,
	exportNext
} from '@arbitrary-ui/viewer/export/export-as';

describe('which way Export goes', () => {
	it('allows the page and a PDF for every document, the rest as the document can', () => {
		expect(
			exportAllowed({ files: false, fields: false, schema: true })
		).toEqual({
			page: true,
			pdf: true,
			files: false,
			fields: false,
			schema: true
		});
	});

	it('keeps the choice made last time while the document allows it', () => {
		const allowed = exportAllowed({ files: true, fields: true, schema: true });
		for (const as of EXPORT_AS) expect(exportNext(as, allowed)).toBe(as);
	});

	it('exports the page where the document can’t be exported the way picked last', () => {
		const allowed = exportAllowed({ files: true, fields: true, schema: false });
		expect(exportNext('schema', allowed)).toBe('page');
		expect(exportNext('fields', allowed)).toBe('fields');
	});
});

describe('the format a copy with added columns is written in', () => {
	it.each([
		['a.xml', '<a><b>1</b><b>2</b></a>'],
		['a.toml', '[[x]]\na = 1\n'],
		['a.log', '2026-01-01 10:00:00 INFO a\n2026-01-01 10:00:01 ERROR b\n'],
		['a.ndjson', '{"level":"info"}\n{"level":"warn"}\n'],
		['a.csv', 'a,b\n1,2\n3,4\n\nc,d,e\n5,6,7\n8,9,0\n'],
		['b.csv', 'a,b\n1,2\n'],
		['a.yaml', 'a: 1\n'],
		['a.json', '[{"a":1}]']
	])('is said for %s where it isn’t the file’s own', (name, text) => {
		const read = readDocument(text, name, {}, false);
		const copy = copyWithAddedFields(text, name, {})!;
		const own = copy.name === name.replace('.', '.with-fields.');
		expect(
			copiedAs({
				format: read.textFormat,
				log: read.parsed.log,
				value: read.value
			})
		).toBe(own ? undefined : copy.format);
	});
});
