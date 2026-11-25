import { describe, expect, it } from 'vitest';
import type { Decoded, ReadFile } from '@arbitrary-ui/core/input/decode';
import { filesToShow } from './files-to-show';

/** Reads `text` as the file `name`, its encoding known unless `by` says otherwise. */
const file = (
	name: string,
	text: string,
	more: Partial<ReadFile> & { by?: Decoded['by'] } = {}
): ReadFile => {
	const { by = 'utf-8', ...rest } = more;
	return {
		name,
		bytes: new Uint8Array(),
		decoded: { text, encoding: 'utf-8', by },
		...rest
	};
};

const skippedOne = [{ name: 'broken.bin', error: 'unreadable' }];

describe('filesToShow', () => {
	it('shows one file as itself, with nothing to compare', () => {
		const s = filesToShow([file('orders.json', '[{"id":1}]')]);
		expect(s).toMatchObject({
			misnamed: [],
			content: { text: '[{"id":1}]' },
			openedName: 'orders',
			comparison: undefined,
			comparedProblems: []
		});
	});

	it('compares several, keeping their files for an export', () => {
		const a = file('a.json', '{"x":1}');
		const b = file('b.json', '{"x":2}');
		const s = filesToShow([a, b]);
		if (!('content' in s)) throw new Error('nothing shown');
		expect(s.openedName).toBe('a + b');
		expect(s.comparison?.files).toEqual([a, b]);
		expect(s.comparison?.text).toBe(s.content.text);
	});

	it("applies a schema dropped with its data, and names a folder's files by the folder", () => {
		const s = filesToShow(
			[
				file('orders.json', '[]'),
				file('orders.schema.json', '{"type":"array"}')
			],
			[],
			'shop'
		);
		expect(s).toMatchObject({
			content: { text: '[]', schema: '{"type":"array"}' },
			openedName: 'shop',
			openedFolder: 'shop'
		});
	});

	it('shows a schema dropped alone as data', () => {
		const s = filesToShow([file('orders.schema.json', '{"type":"array"}')]);
		expect(s).toMatchObject({ content: { text: '{"type":"array"}' } });
	});

	it('lists files whose encoding was guessed, and files misnamed', () => {
		const guessed = file('old.csv', 'a;b', { by: 'guess' });
		const s = filesToShow([
			guessed,
			file('song.mp3', '{}', { misnamed: true })
		]);
		expect(s).toMatchObject({ guessed: [guessed], misnamed: ['song.mp3'] });
	});

	it('shows an empty file as itself: there is something to write in it', () => {
		expect(filesToShow([file('empty.csv', '')])).toMatchObject({
			content: { text: '' },
			openedName: 'empty'
		});
	});

	it('leaves what shows when none reads, saying why', () => {
		expect(filesToShow([], skippedOne)).toEqual({
			misnamed: [],
			skipped: skippedOne
		});
		// Only labels: nothing to apply them to, and nothing new to say.
		expect(filesToShow([file('labels.json', '{}')])).toEqual({
			misnamed: [],
			skipped: undefined
		});
	});
});
