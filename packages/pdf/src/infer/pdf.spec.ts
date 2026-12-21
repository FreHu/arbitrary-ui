import { describe, expect, it } from 'vitest';
import { isPdf, isPdfDocument, pdfDocument } from './pdf';

const bytes = (s: string) => new TextEncoder().encode(s);

describe('an opened PDF', () => {
	it('names its file, its version as its header states it, and its size', () => {
		const head = bytes('%PDF-1.7\n%âãÏÓ\n1 0 obj');
		expect(
			pdfDocument('manual.pdf', head, {
				tail: new Uint8Array(),
				size: 2_400_000
			})
		).toEqual({
			pdf: 'manual.pdf',
			format: 'PDF',
			version: '1.7',
			fileSize: 2_400_000
		});
		expect(isPdfDocument(pdfDocument('a.pdf', head))).toBe(true);
	});

	it('is told by its header anywhere in its first 1024 bytes, as the specification allows', () => {
		expect(isPdf(bytes('%PDF-2.0\n'))).toBe(true);
		expect(isPdf(bytes(`${' '.repeat(500)}%PDF-1.4`))).toBe(true);
		expect(isPdf(bytes(`${' '.repeat(1100)}%PDF-1.4`))).toBe(false);
		expect(isPdf(bytes('<html><body>not a pdf</body></html>'))).toBe(false);
	});

	it('is a document only with its format and size: data naming a pdf isn’t one', () => {
		expect(isPdfDocument({ pdf: 'x.pdf' })).toBe(false);
		expect(isPdfDocument({ invoice: 'inv/1.pdf', format: 'PDF' })).toBe(false);
	});
});
