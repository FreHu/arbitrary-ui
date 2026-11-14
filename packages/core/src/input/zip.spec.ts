import { describe, expect, it } from 'vitest';
import { crc32, zip } from './zip';

const inflateRaw = async (body: Uint8Array) =>
	new Uint8Array(
		await new Response(
			new Blob([body.slice()])
				.stream()
				.pipeThrough(new DecompressionStream('deflate-raw'))
		).arrayBuffer()
	);

/**
 * The archive's files, read through its central directory as an unzip tool does. The CRC is
 * checked with core's own, which the last spec holds to the standard check value.
 */
async function unzip(bytes: Uint8Array) {
	const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const end = bytes.length - 22;
	expect(v.getUint32(end, true)).toBe(0x06054b50);
	const count = v.getUint16(end + 10, true);
	let at = v.getUint32(end + 16, true);
	const files: { name: string; text: string; method: number; flags: number }[] =
		[];
	for (let i = 0; i < count; i++) {
		expect(v.getUint32(at, true)).toBe(0x02014b50);
		const flags = v.getUint16(at + 8, true);
		const method = v.getUint16(at + 10, true);
		const crc = v.getUint32(at + 16, true);
		const size = v.getUint32(at + 20, true);
		const nameLength = v.getUint16(at + 28, true);
		const local = v.getUint32(at + 42, true);
		const name = new TextDecoder().decode(
			bytes.subarray(at + 46, at + 46 + nameLength)
		);
		expect(v.getUint32(local, true)).toBe(0x04034b50);
		const start =
			local
			+ 30
			+ v.getUint16(local + 26, true)
			+ v.getUint16(local + 28, true);
		const body = bytes.subarray(start, start + size);
		const raw = method === 8 ? await inflateRaw(body) : body;
		expect(crc32(raw)).toBe(crc);
		files.push({
			name,
			text: new TextDecoder().decode(raw),
			method,
			flags
		});
		at += 46 + nameLength;
	}
	return files;
}

describe('zip', () => {
	it('writes files an unzip tool reads back as they were', async () => {
		const rows = JSON.stringify(
			Array.from({ length: 500 }, (_, i) => ({ id: i, city: 'Praha' }))
		);
		const files = await unzip(
			await zip([
				{ name: 'orders.json', data: rows },
				{ name: 'objednávky.cs.labels.json', data: '{"city":"Město"}' },
				{ name: 'empty.css', data: '' }
			])
		);
		expect(files.map((f) => [f.name, f.text])).toEqual([
			['orders.json', rows],
			['objednávky.cs.labels.json', '{"city":"Město"}'],
			['empty.css', '']
		]);
		// Repetitive text is deflated; what deflating wouldn't shrink is stored.
		expect(files.map((f) => f.method)).toEqual([8, 0, 0]);
		expect(files.every((f) => f.flags & 0x0800)).toBe(true);
	});

	it('computes the CRC-32 zip expects', () => {
		const bytes = new TextEncoder().encode('123456789');
		expect(crc32(bytes)).toBe(0xcbf43926);
		expect(crc32(new Uint8Array())).toBe(0);
	});
});
