import {
	Kind,
	type Column,
	type Header,
	type Path,
	type Whole
} from './format';

const NEWLINE = 10;
const code = (c: string) => c.charCodeAt(0);
const [QUOTE, COLON, COMMA, MINUS, ZERO] = ['"', ':', ',', '-', '0'].map(code);
const [OPEN, CLOSE, OPEN_LIST, CLOSE_LIST] = ['{', '}', '[', ']'].map(code);

const encoder = new TextEncoder();
const bytesOf = (s: string) => encoder.encode(s);

/** Unpacks what packColumns packed (format.ts): the same text, byte for byte in UTF-8. */
export function unpackColumns(packed: Uint8Array): Uint8Array<ArrayBuffer> {
	const headerEnd =
		4 + new DataView(packed.buffer, packed.byteOffset).getUint32(0);
	const [length, root] = JSON.parse(
		new TextDecoder().decode(packed.subarray(4, headerEnd))
	) as Header;
	const streams = packed.subarray(headerEnd);
	const out = new Uint8Array(length);
	let end = 0;

	const put = (t: Uint8Array) => {
		// Short texts, millions of them: a loop beats a call into the engine.
		for (let i = 0; i < t.length; i++) out[end + i] = t[i];
		end += t.length;
	};
	/** Puts `v`, a whole number not below zero, in at least `least` digits. */
	const putDigits = (v: number, least: number) => {
		let to = end + 1;
		for (let rest = v; rest >= 10; rest = Math.floor(rest / 10)) to++;
		to = Math.max(to, end + least);
		for (let i = to - 1; i >= end; i--) {
			const rest = Math.floor(v / 10);
			out[i] = ZERO + v - rest * 10;
			v = rest;
		}
		end = to;
	};
	const putWhole = (v: number) => {
		if (v < 0) out[end++] = MINUS;
		putDigits(Math.abs(v), 1);
	};
	/** Puts `v` hundredths, thousandths…, by `places`, without zeros at the end. */
	const putDecimal = (v: number, places: number) => {
		if (v < 0) out[end++] = MINUS;
		const digits = String(Math.abs(v)).padStart(places + 1, '0');
		const point = digits.length - places;
		const decimals = digits.slice(point).replace(/0+$/, '');
		const text = digits.slice(0, point) + (decimals && `.${decimals}`);
		for (let i = 0; i < text.length; i++) out[end++] = text.charCodeAt(i);
	};

	const wholes = ([at, count, width, low]: Whole): Float64Array => {
		const values = new Float64Array(count).fill(low);
		for (let w = 0; w < width; w++)
			for (let i = 0; i < count; i++)
				values[i] += streams[at + w * count + i] * 256 ** w;
		return values;
	};

	/** Makes what puts a column's next value. */
	const columnReader = (c: Column): (() => void) => {
		let i = 0;
		switch (c.as) {
			case 'same': {
				const text = bytesOf(c.text);
				return () => put(text);
			}
			case 'list': {
				const texts = c.texts.map(bytesOf);
				const which = wholes(c.which);
				return () => put(texts[which[i++]]);
			}
			case 'whole': {
				const values = wholes(c.numbers);
				return () => putWhole(values[i++]);
			}
			case 'decimal': {
				const values = wholes(c.numbers);
				return () => putDecimal(values[i++], c.places);
			}
			case 'digits': {
				const [first, ...rest] = c.texts.map(bytesOf);
				const runs = c.runs.map((r, n) => ({
					least: r.least,
					values: wholes(r.numbers),
					after: rest[n]
				}));
				return () => {
					put(first);
					for (const r of runs) {
						putDigits(r.values[i], r.least);
						put(r.after);
					}
					i++;
				};
			}
			case 'text': {
				let at = c.at;
				return () => {
					for (let b = streams[at++]; b !== NEWLINE; b = streams[at++])
						out[end++] = b;
				};
			}
		}
	};
	const columnOf = (c: Column | undefined) =>
		c ? columnReader(c) : () => undefined;

	const words = {
		[Kind.true]: bytesOf('true'),
		[Kind.false]: bytesOf('false'),
		[Kind.null]: bytesOf('null')
	};

	/** Makes what puts a path's next value. */
	const pathReader = (p: Path): (() => void) => {
		const kinds = typeof p.kinds === 'number' ? undefined : wholes(p.kinds);
		const string = columnOf(p.strings);
		const number = columnOf(p.numbers);
		const key = columnOf(p.keys);
		const shape = p.shape && wholes(p.shape);
		const lengths = p.lengths && wholes(p.lengths);
		const children = (p.children ?? []).map(pathReader);
		const item = children[p.item ?? 0];
		const shapes = (p.shapes ?? []).map((fields) =>
			fields.map(([k, child], i) => ({
				key: bytesOf(`${i ? ',' : ''}"${k}":`),
				value: children[child]
			}))
		);
		let values = 0;
		let objects = 0;
		let lists = 0;
		/** Puts the next list or map: its items, each after what `before` puts. */
		const putItems = (open: number, close: number, before: () => void) => {
			out[end++] = open;
			const n = lengths![lists++];
			for (let i = 0; i < n; i++) {
				if (i) out[end++] = COMMA;
				before();
				item();
			}
			out[end++] = close;
		};
		const putString = (text: () => void) => {
			out[end++] = QUOTE;
			text();
			out[end++] = QUOTE;
		};
		const putKey = () => {
			putString(key);
			out[end++] = COLON;
		};
		const nothing = () => undefined;
		return () => {
			const kind = (kinds ? kinds[values++] : p.kinds) as Kind;
			switch (kind) {
				case Kind.string:
					return putString(string);
				case Kind.number:
					return number();
				case Kind.array:
					return putItems(OPEN_LIST, CLOSE_LIST, nothing);
				case Kind.map:
					return putItems(OPEN, CLOSE, putKey);
				case Kind.object:
					out[end++] = OPEN;
					for (const field of shapes[shape ? shape[objects++] : 0]) {
						put(field.key);
						field.value();
					}
					out[end++] = CLOSE;
					return;
				default:
					put(words[kind]);
			}
		};
	};

	pathReader(root)();
	if (end !== length)
		throw new Error(`Unpacked ${end} bytes of a document of ${length}.`);
	return out;
}
