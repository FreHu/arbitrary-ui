import { expect, it } from 'vitest';
import { mimeOfPath, typedBlob } from './media-type';

it('names a file’s media type by its extension, whatever follows its name', () => {
	expect(mimeOfPath('pics/pic.svg')).toBe('image/svg+xml');
	expect(mimeOfPath('pics/PIC.SVG?v=2#dark')).toBe('image/svg+xml');
	expect(mimeOfPath('pics/dot.png')).toBe('image/png');
	for (const path of ['notes', 'a.unknown', 'v1.2/readme', 'x.constructor'])
		expect(mimeOfPath(path)).toBeUndefined();
});

it('gives a file its type where the host gave none, and leaves the host’s', () => {
	expect(typedBlob(new Blob(['x']), 'a.svg').type).toBe('image/svg+xml');
	const own = new Blob(['x'], { type: 'text/html' });
	expect(typedBlob(own, 'a.svg')).toBe(own);
});
