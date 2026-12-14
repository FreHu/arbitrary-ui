import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { writeInPlace, type TextChange } from './write-in-place';

const folder = mkdtempSync(join(tmpdir(), 'write-in-place-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
let n = 0;

/** Writes `bytes` to a file of its own, changes it as `c` says in chunks of `chunk` bytes, and gives the result and the bytes after. */
async function change(
	bytes: string | Uint8Array,
	c: TextChange,
	chunk?: number
) {
	const path = join(folder, `${n++}.csv`);
	writeFileSync(path, bytes);
	const result = await writeInPlace(path, c, chunk);
	return { result, text: readFileSync(path, 'utf8') };
}

/** Changes the first `was` in `text` to `to`. */
const replacing = (text: string, was: string, to: string): TextChange => {
	const start = text.indexOf(was);
	return { start, end: start + was.length, text: to, was };
};

const ROWS = Array.from(
	{ length: 200 },
	(_, i) => `${i},Customer ${i},${i / 100}`
).join('\n');

describe('a change written where it is in the file', () => {
	it('writes a change of the same length over its own bytes', async () => {
		expect(await change(ROWS, replacing(ROWS, '0.01', '9.99'))).toEqual({
			result: 'written',
			text: ROWS.replace('0.01', '9.99')
		});
	});

	// Chunks of 7 bytes: the tail moves in many steps, across the change's own bytes.
	it.each([
		['shorter', 'Customer 3', 'C3'],
		['longer', 'Customer 3', 'A customer named three'],
		['emptied', ',Customer 3', ''],
		['at the very end', '1.99', '1.99 and more']
	])('moves the tail when the change is %s', async (_, was, to) => {
		expect(await change(ROWS, replacing(ROWS, was, to), 7)).toEqual({
			result: 'written',
			text: ROWS.replace(was, to)
		});
	});

	it('counts characters as the viewer does: past a byte-order mark, accents and emoji', async () => {
		const text = 'name,note\nZoë,🍐 pear\nŽofia,ok\n';
		const bom = new Uint8Array([
			0xef,
			0xbb,
			0xbf,
			...new TextEncoder().encode(text)
		]);
		const c = replacing(text, 'ok', 'very good');
		const after = await change(bom, c, 5);
		expect(after.result).toBe('written');
		// readFileSync keeps the mark: it stays in the file.
		expect(after.text.codePointAt(0)).toBe(0xfeff);
		expect(after.text.slice(1)).toBe(text.replace('ok', 'very good'));
	});

	it('writes nothing where the file no longer holds what was read there', async () => {
		const c = { ...replacing(ROWS, '0.01', '9.99'), was: '0.02' };
		expect(await change(ROWS, c)).toEqual({ result: 'changed', text: ROWS });
		const past = {
			start: ROWS.length + 5,
			end: ROWS.length + 9,
			text: 'x',
			was: 'abcd'
		};
		expect((await change(ROWS, past)).result).toBe('changed');
	});

	it('leaves a file that isn’t UTF-8 to be written whole, in its own encoding', async () => {
		// "Žofia" in windows-1250: 0x8E is no UTF-8 byte.
		const bytes = new Uint8Array([
			0x8e, 0x6f, 0x66, 0x69, 0x61, 0x2c, 0x6f, 0x6b
		]);
		const c = { start: 6, end: 8, text: 'no', was: 'ok' };
		const path = join(folder, 'cp1250.csv');
		writeFileSync(path, bytes);
		expect(await writeInPlace(path, c)).toBe('not-utf-8');
		expect(new Uint8Array(readFileSync(path))).toEqual(bytes);
	});
});
