import { describe, expect, it } from 'vitest';
import { EXPORT_AS, exportAllowed, exportNext } from './export-as';

describe('which way Export goes', () => {
	it('allows the page, a PDF and files for every document, the rest as the document can', () => {
		expect(exportAllowed({ fields: false, schema: true })).toEqual({
			page: true,
			pdf: true,
			files: true,
			fields: false,
			schema: true
		});
	});

	it('keeps the choice made last time while the document allows it', () => {
		const allowed = exportAllowed({ fields: true, schema: true });
		for (const as of EXPORT_AS) expect(exportNext(as, allowed)).toBe(as);
	});

	it('exports the page where the document can’t be exported the way picked last', () => {
		const allowed = exportAllowed({ fields: true, schema: false });
		expect(exportNext('schema', allowed)).toBe('page');
		expect(exportNext('fields', allowed)).toBe('fields');
	});
});
