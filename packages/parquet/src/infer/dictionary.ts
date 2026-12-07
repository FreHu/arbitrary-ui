// Reads a text column's distinct values from the dictionaries its writer kept, one per row group,
// without decoding its rows. A dictionary sits at the start of the column's chunk in each row
// group: a page header (Thrift's compact protocol, as Parquet writes it), then the values, PLAIN.
// hyparquet's own `parquetHeader` and `readPage`, exported from its column module, could read them
// instead; not tried yet.
import type {
	ColumnMetaData,
	CompressionCodec,
	Compressors,
	FileMetaData
} from 'hyparquet';

/** Sets how many bytes a dictionary may take when the footer can't say whether it's complete. */
const UNSURE_DICTIONARY_BYTES = 64 * 1024;

/**
 * Tells whether a column chunk's dictionary holds every value of it, by the footer alone. A writer
 * gives up on a dictionary that grows too big (pyarrow at 1 MB) and writes the rest PLAIN: its data
 * pages say so. Without that record, only a small dictionary is read.
 */
export function completeDictionary(m: ColumnMetaData): boolean {
	if (m.dictionary_page_offset === undefined) return false;
	if (m.encoding_stats)
		return !m.encoding_stats.some(
			(s) => s.page_type !== 'DICTIONARY_PAGE' && s.encoding === 'PLAIN'
		);
	return (
		Number(m.data_page_offset - m.dictionary_page_offset)
		<= UNSURE_DICTIONARY_BYTES
	);
}

/**
 * Lists the distinct text values of top-level column `name` from its dictionaries, or returns
 * undefined where a row group has none that holds all of its values: then only reading the rows
 * would tell.
 */
export function dictionaryValues(
	bytes: Uint8Array,
	metadata: FileMetaData,
	name: string,
	decompress: (
		input: Uint8Array,
		size: number,
		codec: CompressionCodec
	) => Uint8Array
): Set<string> | undefined {
	const values = new Set<string>();
	for (const group of metadata.row_groups) {
		const chunk = group.columns.find(
			(c) => c.meta_data?.path_in_schema.join('.') === name
		)?.meta_data;
		if (!chunk || chunk.type !== 'BYTE_ARRAY' || !completeDictionary(chunk))
			return undefined;
		const page = dictionaryPage(bytes, Number(chunk.dictionary_page_offset));
		if (!page) return undefined;
		const plain = decompress(page.body, page.uncompressed, chunk.codec);
		const text = byteArrays(plain, page.count);
		if (!text) return undefined;
		for (const v of text) values.add(v);
	}
	return values;
}

/** Builds the decompressor dictionaryValues takes, from hyparquet's Snappy and the codecs beside it. */
export function decompressor(
	snappy: (input: Uint8Array, output: Uint8Array) => void,
	codecs: Compressors
) {
	return (input: Uint8Array, size: number, codec: CompressionCodec) => {
		if (codec === 'UNCOMPRESSED') return input;
		if (codec === 'SNAPPY') {
			const out = new Uint8Array(size);
			snappy(input, out);
			return out;
		}
		const run = codecs[codec];
		if (!run) throw new Error(`no decompressor for ${codec}`);
		return run(input, size);
	};
}

/** Reads the dictionary page at `offset`: its values' count, their bytes, and their size unpacked. */
function dictionaryPage(bytes: Uint8Array, offset: number) {
	const r = new CompactReader(bytes, offset);
	const header = r.struct();
	const type = header.get(1);
	const uncompressed = header.get(2);
	const compressed = header.get(3);
	const dict = header.get(7);
	if (
		type !== 2
		|| typeof uncompressed !== 'number'
		|| typeof compressed !== 'number'
		|| !(dict instanceof Map)
	)
		return undefined;
	const count = dict.get(1);
	if (typeof count !== 'number') return undefined;
	return {
		count,
		uncompressed,
		body: bytes.subarray(r.at, r.at + compressed)
	};
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** Marks bytes that aren't text though they are UTF-8: control characters, as table.ts's text() does. */
// eslint-disable-next-line no-control-regex -- control characters mark bytes that aren't text
const CONTROL = /[\u0000-\u0008\u000e-\u001f]/;

/**
 * Reads `count` PLAIN byte arrays (a 4-byte length, then the bytes) as UTF-8 text; undefined if one
 * isn't, or holds control characters, as a hash's bytes may.
 */
function byteArrays(b: Uint8Array, count: number): string[] | undefined {
	const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
	const out: string[] = [];
	let at = 0;
	for (let i = 0; i < count; i++) {
		if (at + 4 > b.length) return undefined;
		const n = view.getUint32(at, true);
		at += 4;
		if (at + n > b.length) return undefined;
		try {
			const s = utf8.decode(b.subarray(at, at + n));
			if (CONTROL.test(s)) return undefined;
			out.push(s);
		} catch {
			return undefined;
		}
		at += n;
	}
	return out;
}

type Thrift = number | bigint | boolean | Uint8Array | Thrift[] | ThriftStruct;
type ThriftStruct = Map<number, Thrift>;

/**
 * Reads Thrift's compact protocol, as much of it as a page header uses: numbers, booleans, bytes,
 * lists and structs, each struct a map from field id to value.
 */
class CompactReader {
	at: number;
	readonly #b: Uint8Array;

	constructor(b: Uint8Array, at: number) {
		this.#b = b;
		this.at = at;
	}

	#byte(): number {
		if (this.at >= this.#b.length)
			throw new Error('page header runs past the file');
		return this.#b[this.at++];
	}

	#varint(): bigint {
		let n = 0n;
		let shift = 0n;
		for (;;) {
			const b = this.#byte();
			n |= BigInt(b & 0x7f) << shift;
			if (!(b & 0x80)) return n;
			shift += 7n;
		}
	}

	#zigzag(): bigint {
		const n = this.#varint();
		return (n >> 1n) ^ -(n & 1n);
	}

	#value(type: number): Thrift {
		switch (type) {
			case 1:
				return true;
			case 2:
				return false;
			case 3:
				return this.#byte();
			case 4:
			case 5:
				return Number(this.#zigzag());
			case 6:
				return this.#zigzag();
			case 7:
				this.at += 8;
				return 0;
			case 8: {
				const n = Number(this.#varint());
				this.at += n;
				return this.#b.subarray(this.at - n, this.at);
			}
			case 9:
			case 10:
				return this.#list();
			case 11:
				return this.#map();
			case 12:
				return this.struct();
			default:
				throw new Error(`unknown Thrift type ${type}`);
		}
	}

	#list(): Thrift[] {
		const head = this.#byte();
		const size = head >> 4 === 15 ? Number(this.#varint()) : head >> 4;
		const type = head & 0x0f;
		// A boolean in a list is a byte of its own.
		return Array.from({ length: size }, () =>
			type === 1 || type === 2 ? this.#byte() === 1 : this.#value(type)
		);
	}

	#map(): Thrift[] {
		const size = Number(this.#varint());
		if (!size) return [];
		const types = this.#byte();
		const out: Thrift[] = [];
		for (let i = 0; i < size; i++)
			out.push(this.#value(types >> 4), this.#value(types & 0x0f));
		return out;
	}

	/** Reads a struct's fields up to its stop byte. */
	struct(): ThriftStruct {
		const fields: ThriftStruct = new Map();
		let id = 0;
		for (;;) {
			const head = this.#byte();
			if (head === 0) return fields;
			const delta = head >> 4;
			id = delta ? id + delta : Number(this.#zigzag());
			fields.set(id, this.#value(head & 0x0f));
		}
	}
}
