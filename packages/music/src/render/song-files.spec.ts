import { describe, expect, it } from 'vitest';
import { soundTags } from '../infer/sound-tags';
import { tagBytes } from './song-files';

/** Encodes one byte a character, as MP4 writes its box names (`©nam`). */
const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const box = (type: string, ...body: Uint8Array[]) => {
	const size = 8 + body.reduce((n, b) => n + b.length, 0);
	const out = new Uint8Array(size);
	new DataView(out.buffer).setUint32(0, size);
	out.set(latin1(type), 4);
	let at = 8;
	for (const b of body) {
		out.set(b, at);
		at += b.length;
	}
	return out;
};

describe('tagBytes', () => {
	it("reads an M4A's tags from its movie box at the end, past the head it reads", async () => {
		const title = box(
			'\xa9nam',
			box('data', new Uint8Array([0, 0, 0, 1, 0, 0, 0, 0]), latin1('Creatures'))
		);
		const file = new Blob([
			box('ftyp', latin1('M4A '), new Uint8Array(4)),
			box('mdat', new Uint8Array(9 * 1024 * 1024)),
			box(
				'moov',
				box(
					'udta',
					box(
						'meta',
						new Uint8Array(4),
						box('hdlr', new Uint8Array(25)),
						box('ilst', title)
					)
				)
			)
		]);
		expect(soundTags(await tagBytes(file)).title).toBe('Creatures');
	});
});
