import { describe, expect, it } from 'vitest';
import { box, utf16 } from '@arbitrary-ui/core/infer/binary-testing';
import { soundTags } from '../infer/sound-tags';
import { readLyrics, tagBytes } from './song-files';

it('reads lyrics saved as UTF-16', async () => {
	const lrc = '[00:01.00]Žluťoučký kůň\n[00:02.00]úpěl';
	const folder = () => Promise.resolve(new Blob([utf16(lrc)]));
	expect(await readLyrics(folder, 'a.lrc')).toBe(lrc);
});

describe('tagBytes', () => {
	it("reads an M4A's tags from its movie box at the end, past the head it reads", async () => {
		const title = box(
			'\xa9nam',
			box('data', [0, 0, 0, 1, 0, 0, 0, 0], 'Creatures')
		);
		const file = new Blob([
			box('ftyp', 'M4A ', new Uint8Array(4)),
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
