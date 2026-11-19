// Writes a zip archive (PKWARE's APPNOTE.TXT) without a library: each file deflated by the
// browser's own CompressionStream, or stored when that doesn't make it smaller. No zip64, so
// under 4 GB and 65,535 files; no encryption.

export interface ZipFile {
	/** Holds its path in the archive, with `/` between folders. */
	name: string;
	data: string | Uint8Array;
}

const CRC_TABLE = (() => {
	const t = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		t[n] = c >>> 0;
	}
	return t;
})();

/** Computes the CRC-32 a zip stores of each file (the one gzip and PNG use). */
export function crc32(bytes: Uint8Array): number {
	let c = 0xffffffff;
	for (let i = 0; i < bytes.length; i++)
		c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

async function deflateRaw(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
	const stream = new Blob([bytes])
		.stream()
		.pipeThrough(new CompressionStream('deflate-raw'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Turns a date into the MS-DOS date and time, as zip keeps them: local time, to two seconds, from 1980. */
function dosTime(d: Date): { time: number; date: number } {
	const year = Math.max(1980, d.getFullYear());
	return {
		time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
		date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
	};
}

/** Marks names and comments as UTF-8: bit 11. */
const UTF8 = 0x0800;
const STORED = 0;
const DEFLATED = 8;

/** Packs the files into one zip archive, each dated `at`. */
export async function zip(
	files: ZipFile[],
	at = new Date()
): Promise<Uint8Array<ArrayBuffer>> {
	const encoder = new TextEncoder();
	const { time, date } = dosTime(at);
	const parts: Uint8Array[] = [];
	const central: Uint8Array[] = [];
	let offset = 0;
	for (const f of files) {
		const name = encoder.encode(f.name);
		const raw: Uint8Array<ArrayBuffer> =
			typeof f.data === 'string'
				? encoder.encode(f.data)
				: new Uint8Array(f.data);
		const deflated = await deflateRaw(raw);
		const packed = deflated.length < raw.length;
		const body = packed ? deflated : raw;
		const crc = crc32(raw);

		const local = new Uint8Array(30 + name.length);
		const l = new DataView(local.buffer);
		l.setUint32(0, 0x04034b50, true);
		l.setUint16(4, 20, true); // version needed: 2.0, deflate
		l.setUint16(6, UTF8, true);
		l.setUint16(8, packed ? DEFLATED : STORED, true);
		l.setUint16(10, time, true);
		l.setUint16(12, date, true);
		l.setUint32(14, crc, true);
		l.setUint32(18, body.length, true);
		l.setUint32(22, raw.length, true);
		l.setUint16(26, name.length, true);
		local.set(name, 30);

		const entry = new Uint8Array(46 + name.length);
		const c = new DataView(entry.buffer);
		c.setUint32(0, 0x02014b50, true);
		c.setUint16(4, 20, true); // made by: 2.0, MS-DOS attributes
		c.setUint16(6, 20, true);
		c.setUint16(8, UTF8, true);
		c.setUint16(10, packed ? DEFLATED : STORED, true);
		c.setUint16(12, time, true);
		c.setUint16(14, date, true);
		c.setUint32(16, crc, true);
		c.setUint32(20, body.length, true);
		c.setUint32(24, raw.length, true);
		c.setUint16(28, name.length, true);
		c.setUint32(42, offset, true);
		entry.set(name, 46);

		parts.push(local, body);
		central.push(entry);
		offset += local.length + body.length;
	}
	const centralSize = central.reduce((n, e) => n + e.length, 0);
	const end = new Uint8Array(22);
	const e = new DataView(end.buffer);
	e.setUint32(0, 0x06054b50, true);
	e.setUint16(8, files.length, true);
	e.setUint16(10, files.length, true);
	e.setUint32(12, centralSize, true);
	e.setUint32(16, offset, true);

	const all = [...parts, ...central, end];
	const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
	let at2 = 0;
	for (const p of all) {
		out.set(p, at2);
		at2 += p.length;
	}
	return out;
}
