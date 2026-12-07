// Reads the files media/write.py wrote: pictures and sounds held as bytes, in Hugging Face's struct of
// `bytes` and `path` and in plain binary columns.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { readParquet } from './table';

const files = import.meta.glob<string>('./media/*.parquet', {
	query: '?inline',
	import: 'default',
	eager: true
});

const bytes = async (url: string) =>
	new Uint8Array(await (await fetch(url)).arrayBuffer());

const read = async (name: string) =>
	(await readParquet(await bytes(files[`./media/${name}.parquet`]))).records;

const starts = (head: Uint8Array, text: string, at = 0) =>
	[...text].every((c, i) => head[at + i] === c.charCodeAt(0));

/** Opens base64 text far enough to see the file it starts with. */
const headOf = (b64: unknown) =>
	Uint8Array.from(atob(String(b64).slice(0, 24)), (c) => c.charCodeAt(0));

describe('pictures and sounds held as bytes', () => {
	// Stands in for the images and music plugins, which know their files by their first bytes.
	beforeAll(() =>
		install({
			name: 'media-spec',
			files: [
				{
					extensions: ['.png', '.jpg', '.gif'],
					mime: 'image/*',
					sniff: (h) =>
						starts(h, '\x89PNG')
						|| starts(h, '\xff\xd8\xff')
						|| starts(h, 'GIF8')
				},
				{
					extensions: ['.wav'],
					mime: 'audio/*',
					sniff: (h) => starts(h, 'RIFF') && starts(h, 'WAVE', 8)
				}
			]
		})
	);
	afterAll(() => uninstall('media-spec'));

	it('shows a picture or sound in the struct `datasets` writes as its base64', async () => {
		const images = await read('hf-images');
		expect(images.map((r) => starts(headOf(r.image), '\x89PNG'))).toEqual([
			true,
			false,
			false
		]);
		expect(images.every((r) => typeof r.image === 'string')).toBe(true);
		const audio = await read('hf-audio');
		expect(audio.every((r) => starts(headOf(r.audio), 'RIFF'))).toBe(true);
	});

	it('names the classes a dataset’s metadata gives a column, and only those', async () => {
		const images = await readParquet(
			await bytes(files['./media/hf-images.parquet'])
		);
		expect(Object.fromEntries(images.valueNames)).toEqual({
			label: { 0: 'red', 1: 'green', 2: 'blue' }
		});
		const raw = await readParquet(
			await bytes(files['./media/raw-bytes.parquet'])
		);
		expect(raw.valueNames.size).toBe(0);
	});

	it('shows a picture or sound in a plain binary column as its base64, other bytes as hex', async () => {
		const [first] = await read('raw-bytes');
		expect(starts(headOf(first.thumb), '\x89PNG')).toBe(true);
		expect(starts(headOf(first.clip), 'RIFF')).toBe(true);
		expect(first.note).toBe('plain text in bytes');
	});

	it('reads a column of bytes one way, though some cells happen to be printable', async () => {
		const table = await readParquet(
			await bytes(files['./media/raw-bytes.parquet'])
		);
		expect(table.records.map((r) => r.digest)).toEqual([
			'000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
			'202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f'
		]);
		const digest = table.summary.find((s) => s.column === 'digest');
		// Control characters are no text: no values listed, the lowest and highest as hex.
		expect(digest).not.toHaveProperty('values');
		expect(digest).toMatchObject({
			min: '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
			max: '202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f'
		});
	});
});
