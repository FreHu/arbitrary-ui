import {
	Kind,
	MAX_DEPTH,
	type Column,
	type Header,
	type Path,
	type Whole
} from './format';
import { Numbers } from '../numbers';

const code = (c: string) => c.charCodeAt(0);
const [QUOTE, BACKSLASH, COLON, COMMA] = ['"', '\\', ':', ','].map(code);
const [OPEN, CLOSE, OPEN_LIST, CLOSE_LIST] = ['{', '}', '[', ']'].map(code);
const [MINUS, ZERO, NINE] = ['-', '0', '9'].map(code);

/** Sets how many fields a path's objects may have in all before their keys read as data (Kind.map). */
const MAX_FIELDS = 400;
/** Sets how many different fields may follow one field: more, and the keys are data. */
const MAX_NEXT = 40;
/** Sets how many orders of fields a path's objects may come in: more, and the keys are data. */
const MAX_SHAPES = 1000;
/** Limits how often reading starts over because a path turned out to hold maps. */
const MAX_RESTARTS = 12;

/** Says the text isn't as JSON.stringify writes it, or nests too deeply: it isn't packed. */
class NotPacked extends Error {}
/** Says the objects at `path` are maps, for reading to start over knowing it. */
class HoldsMaps extends Error {
	readonly path: string;
	constructor(path: string) {
		super(path);
		this.path = path;
	}
}

/** Collects pieces of the text by where they start and end in it. */
class Pieces {
	readonly #text: string;
	readonly #ends = new Numbers();
	constructor(text: string) {
		this.#text = text;
	}
	add(from: number, to: number) {
		this.#ends.push(from);
		this.#ends.push(to);
	}
	get length() {
		return this.#ends.length / 2;
	}
	/** Goes through the pieces in order, until `see` returns false; says whether it saw them all. */
	every(see: (piece: string, i: number) => boolean): boolean {
		const ends = this.#ends.items;
		for (let i = 0; i < ends.length; i += 2)
			if (!see(this.#text.slice(ends[i], ends[i + 1]), i / 2)) return false;
		return true;
	}
}

/**
 * Stands for the fields an object has had so far, in their order. Objects with the same fields in the same
 * order end at the same step.
 */
interface Step {
	/** Holds the field that led here, and the step before it; unset before the first. */
	field?: { key: string; child: Place; before: Step };
	next: Step[];
	/** Numbers the shape of the objects that end here. */
	shape?: number;
}

/** Collects what one path holds over the whole text. */
class Place {
	readonly path: string;
	readonly isMap: boolean;
	readonly kinds = new Numbers();
	readonly strings: Pieces;
	readonly numbers: Pieces;
	readonly keys: Pieces;
	readonly shape = new Numbers();
	readonly lengths = new Numbers();
	readonly start: Step = { next: [] };
	readonly shapes: Step[] = [];
	readonly fields = new Map<string, Place>();
	item?: Place;
	constructor(text: string, path: string, isMap: boolean) {
		this.path = path;
		this.isMap = isMap;
		this.strings = new Pieces(text);
		this.numbers = new Pieces(text);
		this.keys = new Pieces(text);
	}
	get children() {
		return this.item
			? [...this.fields.values(), this.item]
			: [...this.fields.values()];
	}
}

/** Matches the characters a number is written with, from where it is told to start. */
const NUMBER = /[-+.\deE]+/y;

/** Reads the text once and sorts its pieces by path; `maps` are the paths known to hold maps. */
function readPlaces(text: string, maps: ReadonlySet<string>): Place {
	let at = 0;
	const newPlace = (path: string) => new Place(text, path, maps.has(path));
	const expect = (c: number) => {
		if (text.charCodeAt(at++) !== c) throw new NotPacked();
	};
	/** Steps over a string, and gives where its characters start and end. */
	const string = () => {
		expect(QUOTE);
		const from = at;
		for (;;) {
			const end = text.indexOf('"', at);
			if (end < 0) throw new NotPacked();
			let slashes = 0;
			while (text.charCodeAt(end - 1 - slashes) === BACKSLASH) slashes++;
			at = end + 1;
			// A quote after an odd number of backslashes is part of the string.
			if (slashes % 2 === 0) return [from, end] as const;
		}
	};
	/** Steps over a list or map: calls `item` for each of its items, and gives how many there were. */
	const items = (close: number, item: () => void) => {
		at++;
		if (text.charCodeAt(at) === close) {
			at++;
			return 0;
		}
		for (let n = 1; ; n++) {
			item();
			if (text.charCodeAt(at) === close) {
				at++;
				return n;
			}
			expect(COMMA);
		}
	};
	/** Finds the step a field leads to from `step`, and steps over its key. */
	const nextStep = (place: Place, step: Step): Step => {
		// Most objects have the fields of the one before: comparing beats cutting the key out.
		for (const next of step.next) {
			const { key } = next.field!;
			const end = at + 1 + key.length;
			if (
				text.charCodeAt(end) === QUOTE
				&& text.charCodeAt(end + 1) === COLON
				&& text.startsWith(key, at + 1)
			) {
				at = end + 2;
				return next;
			}
		}
		const key = text.slice(...string());
		expect(COLON);
		let child = place.fields.get(key);
		if (
			step.next.length >= MAX_NEXT
			|| (!child && place.fields.size >= MAX_FIELDS)
		)
			throw new HoldsMaps(place.path);
		if (!child) {
			child = newPlace(`${place.path}.${key}`);
			place.fields.set(key, child);
		}
		const next: Step = { field: { key, child, before: step }, next: [] };
		step.next.push(next);
		return next;
	};
	const value = (place: Place, depth: number): void => {
		if (depth > MAX_DEPTH) throw new NotPacked();
		const c = text.charCodeAt(at);
		if (c === QUOTE) {
			place.kinds.push(Kind.string);
			place.strings.add(...string());
		} else if (c === OPEN && !place.isMap) {
			place.kinds.push(Kind.object);
			let step = place.start;
			items(CLOSE, () => {
				step = nextStep(place, step);
				value(step.field!.child, depth + 1);
			});
			if (step.shape === undefined) {
				if (place.shapes.length >= MAX_SHAPES) throw new HoldsMaps(place.path);
				step.shape = place.shapes.push(step) - 1;
			}
			place.shape.push(step.shape);
		} else if (c === OPEN || c === OPEN_LIST) {
			const isMap = c === OPEN;
			place.kinds.push(isMap ? Kind.map : Kind.array);
			const item = (place.item ??= newPlace(`${place.path}[]`));
			const n = items(isMap ? CLOSE : CLOSE_LIST, () => {
				if (isMap) {
					place.keys.add(...string());
					expect(COLON);
				}
				value(item, depth + 1);
			});
			place.lengths.push(n);
		} else if (c === MINUS || (c >= ZERO && c <= NINE)) {
			const from = at;
			NUMBER.lastIndex = at;
			NUMBER.test(text);
			at = NUMBER.lastIndex;
			place.kinds.push(Kind.number);
			place.numbers.add(from, at);
		} else {
			const word = (['true', 'false', 'null'] as const).find((w) =>
				text.startsWith(w, at)
			);
			if (!word) throw new NotPacked();
			place.kinds.push(Kind[word]);
			at += word.length;
		}
	};
	const root = newPlace('$');
	value(root, 0);
	if (at !== text.length) throw new NotPacked();
	return root;
}

const encoder = new TextEncoder();

/** Collects the streams, one after the other. */
class Streams {
	readonly parts: Uint8Array[] = [];
	length = 0;
	/** Adds bytes and returns where they start. */
	add(bytes: Uint8Array): number {
		const at = this.length;
		this.parts.push(bytes);
		this.length += bytes.length;
		return at;
	}
	whole(values: ArrayLike<number> & Iterable<number>): Whole {
		let low = Infinity;
		let high = -Infinity;
		for (const v of values) {
			if (v < low) low = v;
			if (v > high) high = v;
		}
		const count = values.length;
		let width = 0;
		while (high - low >= 256 ** width) width++;
		const bytes = new Uint8Array(count * width);
		for (let i = 0; i < count; i++) {
			let v = values[i] - low;
			for (let w = 0; w < width; w++) {
				const rest = Math.floor(v / 256);
				bytes[w * count + i] = v - rest * 256;
				v = rest;
			}
		}
		return [this.add(bytes), count, width, low];
	}
	text(pieces: Pieces): Column {
		const at = this.length;
		let lines: string[] = [];
		const flush = () => {
			this.add(encoder.encode(lines.join('')));
			lines = [];
		};
		pieces.every((piece) => {
			if (lines.push(`${piece}\n`) === 5000) flush();
			return true;
		});
		flush();
		return { as: 'text', at };
	}
}

/** Sets how many digits a number may have for a double to hold it exactly. */
const MAX_DIGITS = 15;
/** Matches a number as JavaScript writes it: no zeros at either end, no exponent, no `-0`. */
const PLAIN_NUMBER = /^(?!-0$)-?(?:0|[1-9]\d*)(?:\.(\d*[1-9]))?$/;

/** Stores a column of numbers as whole ones or decimals; undefined where one is too long or written otherwise. */
function numbersColumn(pieces: Pieces, streams: Streams): Column | undefined {
	const values = new Float64Array(pieces.length);
	const placesOf = new Uint8Array(pieces.length);
	let places = 0;
	let digits = 0;
	const plain = pieces.every((piece, i) => {
		const m = PLAIN_NUMBER.exec(piece);
		if (!m || piece.length > MAX_DIGITS + 2) return false;
		const own = m[1]?.length ?? 0;
		values[i] = Number(own ? piece.replace('.', '') : piece);
		placesOf[i] = own;
		places = Math.max(places, own);
		digits = Math.max(digits, piece.length - (own && own + 1));
		return places + digits <= MAX_DIGITS;
	});
	if (!plain) return undefined;
	if (!places) return { as: 'whole', numbers: streams.whole(values) };
	for (let i = 0; i < values.length; i++)
		values[i] *= 10 ** (places - placesOf[i]);
	return { as: 'decimal', places, numbers: streams.whole(values) };
}

/** Stores a column of strings that differ only in their digits; undefined for any other. */
function digitsColumn(pieces: Pieces, streams: Streams): Column | undefined {
	let texts: string[] = [];
	let runs: { least: number; padded: number; values: Float64Array }[] = [];
	const alike = pieces.every((piece, i) => {
		if (i === 0) {
			if (piece.length > 64) return false;
			texts = piece.split(/[0-9]+/);
			runs = texts.slice(1).map(() => ({
				least: MAX_DIGITS,
				padded: 0,
				values: new Float64Array(pieces.length)
			}));
			if (!runs.length) return false;
		}
		if (!piece.startsWith(texts[0])) return false;
		let at = texts[0].length;
		for (const [r, run] of runs.entries()) {
			const from = at;
			let v = 0;
			for (; ; at++) {
				const digit = piece.charCodeAt(at) - ZERO;
				if (!(digit >= 0 && digit <= 9)) break;
				v = v * 10 + digit;
			}
			const width = at - from;
			if (width === 0 || width > MAX_DIGITS) return false;
			run.least = Math.min(run.least, width);
			if (width > 1 && piece.charCodeAt(from) === ZERO)
				run.padded = Math.max(run.padded, width);
			run.values[i] = v;
			if (!piece.startsWith(texts[r + 1], at)) return false;
			at += texts[r + 1].length;
		}
		return at === piece.length;
	});
	// `07` beside `7`: padding to the shortest would lose the zero.
	if (!alike || runs.some((r) => r.padded > r.least)) return undefined;
	return {
		as: 'digits',
		texts,
		runs: runs.map((r) => ({
			least: r.least,
			numbers: streams.whole(r.values)
		}))
	};
}

/** Stores a column of few distinct values as their list; undefined where there are more than a quarter. */
function listColumn(
	pieces: Pieces,
	streams: Streams,
	most: number
): Column | undefined {
	const places = new Map<string, number>();
	const which = new Uint16Array(pieces.length);
	const few = pieces.every((piece, i) => {
		let place = places.get(piece);
		if (place === undefined) {
			place = places.size;
			if (place >= most) return false;
			places.set(piece, place);
		}
		which[i] = place;
		return true;
	});
	if (!few) return undefined;
	const texts = [...places.keys()];
	return texts.length === 1
		? { as: 'same', text: texts[0] }
		: { as: 'list', texts, which: streams.whole(which) };
}

/** Stores a column in the first way that fits it; undefined for one without values. */
function columnOf(
	pieces: Pieces,
	streams: Streams,
	numbers = false
): Column | undefined {
	if (!pieces.length) return undefined;
	const most = Math.min(65_536, Math.max(1, pieces.length >> 2));
	return (
		// Numbers in a list are only smaller where there are very few of them.
		listColumn(pieces, streams, numbers ? Math.min(16, most) : most)
		?? (numbers
			? (numbersColumn(pieces, streams) ?? listColumn(pieces, streams, most))
			: digitsColumn(pieces, streams))
		?? streams.text(pieces)
	);
}

function fieldsOf(step: Step): { key: string; child: Place }[] {
	const fields = [];
	for (let s = step; s.field; s = s.field.before) fields.push(s.field);
	return fields.reverse();
}

function storePlace(place: Place, streams: Streams): Path {
	const kinds = place.kinds.items;
	const { children } = place;
	const numberOf = new Map(children.map((c, i) => [c, i]));
	return {
		kinds: kinds.every((k) => k === kinds[0])
			? ((kinds[0] ?? Kind.null) as Kind)
			: streams.whole(kinds),
		strings: columnOf(place.strings, streams),
		numbers: columnOf(place.numbers, streams, true),
		shapes: place.shapes.length
			? place.shapes.map((step) =>
					fieldsOf(step).map(({ key, child }) => [key, numberOf.get(child)!])
				)
			: undefined,
		shape:
			place.shapes.length > 1 ? streams.whole(place.shape.items) : undefined,
		lengths: place.lengths.length
			? streams.whole(place.lengths.items)
			: undefined,
		keys: columnOf(place.keys, streams),
		item: place.item && numberOf.get(place.item),
		children: children.length
			? children.map((c) => storePlace(c, streams))
			: undefined
	};
}

/**
 * Packs JSON text by column (format.ts), for gzip to make smaller than the text. Takes it as
 * JSON.stringify writes it, with no spaces between its parts, and how many `bytes` it is in UTF-8;
 * undefined for any other text, and for a document nested deeper than MAX_DEPTH.
 */
export function packColumns(
	text: string,
	bytes: number
): Uint8Array<ArrayBuffer> | undefined {
	const maps = new Set<string>();
	for (let tries = 0; tries <= MAX_RESTARTS; tries++)
		try {
			const streams = new Streams();
			const header: Header = [
				bytes,
				storePlace(readPlaces(text, maps), streams)
			];
			// eslint-disable-next-line no-restricted-properties -- numbers and strings of our own
			const head = encoder.encode(JSON.stringify(header));
			const packed = new Uint8Array(4 + head.length + streams.length);
			new DataView(packed.buffer).setUint32(0, head.length);
			packed.set(head, 4);
			let at = 4 + head.length;
			for (const part of streams.parts) {
				packed.set(part, at);
				at += part.length;
			}
			return packed;
		} catch (e) {
			if (e instanceof NotPacked) return undefined;
			if (!(e instanceof HoldsMaps)) throw e;
			maps.add(e.path);
		}
	return undefined;
}
