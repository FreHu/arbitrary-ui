// Keeps the values masks hide out of an aui file's options and a schema's examples, which name values of the
// data in their own words. The data itself is masked in place (values/mask.ts).
import {
	parsePattern,
	type AuiFile,
	type AuiOptions,
	type FieldOptions
} from '../infer/aui';
import { isPlainObject } from '../infer/guards';
import { parseJson, stringify } from '../infer/json';
import { MarkdownDoc } from '../infer/markdown';
import { setOwn } from '../infer/record';
import { openedText, REDACTED } from '../infer/values/mask';

/** Matches a word, or a single other character: where a value can start in a text. */
const TOKEN = /[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu;
const WORD = /[\p{L}\p{N}_]/u;

/** Holds the shortest text looked for inside other text; digits alone take more, as `100` is in many a formula. */
const SHORTEST = 3;
const SHORTEST_DIGITS = 5;
/** Holds the shortest value whose place in another file is worth a warning: a first name is in many. */
const TELLING = 8;

/** Lists the options that name a column's values: on a masked one they match nothing. */
const NAMES_VALUES = ['values', 'tones', 'icons', 'filter', 'range'] as const;
/** Lists the parts of a schema that hold a field's values. */
const HOLDS_VALUES = ['examples', 'example', 'default', 'const', 'enum'];

/** Holds the values masks hide in the data an export writes, each with what shows for it. */
export class HiddenValues {
	/** Holds each hidden value and its mask, by the value's first word: the longest first. */
	readonly #byStart = new Map<string, [value: string, mask: string][]>();
	/** Names the masked fields. */
	readonly #fields = new Set<string>();
	/** Names every field of the data: one's name isn't a hidden value, though some value reads the same. */
	readonly #keys = new Set<string>();

	/** Adds what masking `value` into `shown` hid. */
	add(value: unknown, shown: unknown) {
		if (value === shown) return;
		this.#compare(partsOf(value), partsOf(shown), undefined);
		this.#keysOf(partsOf(value));
	}

	/** Adds the fields `auiOptions` mask: what lists their values elsewhere goes, though this data has none of them. */
	addFields(auiOptions: AuiOptions) {
		for (const [pattern, { mask }] of Object.entries(auiOptions)) {
			const steps = parsePattern(pattern) ?? [pattern.trim()];
			const field = steps.findLast((s) => s !== '*' && !/^\d+$/.test(s));
			if (mask && field !== undefined) this.#fields.add(field);
		}
	}

	/** Adds what `other` holds. */
	addAll(other: HiddenValues) {
		for (const f of other.#fields) this.#fields.add(f);
		for (const k of other.#keys) this.#keys.add(k);
		for (const values of other.#byStart.values())
			for (const [value, mask] of values) this.#hide(value, mask);
	}

	/** Tells whether any mask is set, or hid something. */
	get any(): boolean {
		return this.#fields.size > 0 || this.#byStart.size > 0;
	}

	#compare(a: unknown, b: unknown, field: string | undefined): void {
		if (a === b) return;
		if (Array.isArray(a) && Array.isArray(b))
			return a.forEach((x, i) => this.#compare(x, b[i], field));
		if (isPlainObject(a) && isPlainObject(b)) {
			for (const [k, x] of Object.entries(a)) this.#compare(x, b[k], k);
			return;
		}
		const opened = typeof a === 'string' ? openedText(a) : undefined;
		if (opened) {
			const now = typeof b === 'string' ? openedText(b) : undefined;
			if (now) return this.#compare(opened.parts, now.parts, field);
			this.#hide(opened.parts, REDACTED);
		}
		if (field !== undefined) this.#fields.add(field);
		this.#hide(a, typeof b === 'string' ? b : REDACTED);
	}

	#hide(v: unknown, mask: string) {
		if (Array.isArray(v)) return v.forEach((x) => this.#hide(x, REDACTED));
		if (isPlainObject(v)) {
			for (const x of Object.values(v)) this.#hide(x, REDACTED);
			return;
		}
		if (!['string', 'number', 'bigint'].includes(typeof v)) return;
		// A text that holds JSON, as the app opens it: its values are hidden with it.
		if (typeof v === 'string') this.#hide(openedText(v)?.parts, REDACTED);
		const text = String(v).trim();
		const least = /^[\d.,\s]+$/.test(text) ? SHORTEST_DIGITS : SHORTEST;
		if (text.length < least || text === mask) return;
		const start = text.match(TOKEN)?.[0];
		if (start === undefined) return;
		const same = this.#byStart.get(start) ?? [];
		if (same.some(([known]) => known === text)) return;
		same.push([text, mask]);
		same.sort(([x], [y]) => y.length - x.length);
		this.#byStart.set(start, same);
	}

	#keysOf(v: unknown) {
		if (Array.isArray(v)) for (const x of v) this.#keysOf(x);
		else if (isPlainObject(v))
			for (const [k, x] of Object.entries(v)) {
				this.#keys.add(k);
				this.#keysOf(x);
			}
	}

	/** Finds the hidden values in `text`, whole words of it, in order. */
	*#in(text: string): Generator<{ at: number; value: string; mask: string }> {
		if (!this.#byStart.size) return;
		let past = 0;
		for (const { 0: start, index: at } of text.matchAll(TOKEN)) {
			if (at < past) continue;
			const found = this.#byStart
				.get(start)
				?.find(
					([value]) =>
						!this.#keys.has(value)
						&& text.startsWith(value, at)
						&& !(
							WORD.test(value.at(-1)!)
							&& WORD.test(text[at + value.length] ?? '')
						)
				);
			if (!found) continue;
			past = at + found[0].length;
			yield { at, value: found[0], mask: found[1] };
		}
	}

	/** Writes the mask over each hidden value in `text`; the same text where it has none. */
	#inText(text: string): string {
		let out = '';
		let from = 0;
		for (const { at, value, mask } of this.#in(text)) {
			out += text.slice(from, at) + mask;
			from = at + value.length;
		}
		return from ? out + text.slice(from) : text;
	}

	/** Tells whether `text` holds a hidden value long enough to be no other by chance. */
	tellsIn(text: string): boolean {
		for (const { value } of this.#in(text))
			if (value.length >= TELLING) return true;
		return false;
	}

	/** Writes the masks over the hidden values in every text of `value`, its keys included. */
	#inEach(value: unknown): unknown {
		if (typeof value === 'string') return this.#inText(value);
		if (Array.isArray(value)) return value.map((x) => this.#inEach(x));
		if (!isPlainObject(value)) return value;
		const out: Record<string, unknown> = {};
		for (const [k, x] of Object.entries(value))
			setOwn(out, this.#inText(k), this.#inEach(x));
		return out;
	}

	/** Leaves the hidden values out of an aui file's options: those that name a masked column's values go. */
	inOptions<T extends AuiFile | AuiOptions>(options: T): T {
		if (!this.any) return options;
		const out: Record<string, unknown> = {};
		for (const [pattern, own] of Object.entries(options))
			setOwn(out, this.#inPattern(pattern), this.#inFieldOptions(pattern, own));
		return out as T;
	}

	/** Writes a masked item's key in a pattern by its mask: `$.users["ann@example.com"].age`. */
	#inPattern(pattern: string): string {
		return pattern.replace(
			/(\[(["']))((?:\\.|(?!\2)[^\\])*)(\2\])/g,
			(_, open: string, _quote, key: string, close: string) =>
				open + this.#inText(key) + close
		);
	}

	#inFieldOptions(pattern: string, options: unknown): unknown {
		if (!isPlainObject(options)) return options;
		const own = { ...options } as Record<string, unknown> & FieldOptions;
		const steps = parsePattern(pattern) ?? [pattern.trim()];
		if (steps.some((s) => this.#fields.has(s)))
			for (const option of NAMES_VALUES) delete own[option];
		if (isPlainObject(own.expected))
			own.expected = Object.fromEntries(
				Object.entries(own.expected).map(([item, changes]) => [
					item,
					Object.fromEntries(
						Object.entries(changes).filter(([f]) => !this.#fields.has(f))
					)
				])
			);
		// A heading is text somebody wrote, not a field's value.
		const { heading, ...rest } = own;
		return {
			...(this.#inEach(rest) as object),
			...(heading !== undefined && { heading })
		};
	}

	/** Leaves the hidden values out of an aui file's text; undefined where it isn't JSON. */
	inAuiText(text: string): string | undefined {
		return this.#inJson(text, (raw) => {
			const { files, ...own } = raw;
			return {
				...this.inOptions(own as AuiOptions),
				...(files !== undefined && {
					files: Array.isArray(files)
						? files.map((entry) =>
								isPlainObject(entry)
									? this.inOptions(entry as AuiOptions)
									: entry
							)
						: files
				})
			};
		});
	}

	/** Leaves the hidden values out of a schema's text, and what lists a masked field's values; undefined where it isn't JSON. */
	inSchemaText(text: string): string | undefined {
		return this.#inJson(text, (schema) => {
			const stripped = new Set<unknown>();
			const strip = (v: unknown) => {
				if (stripped.has(v)) return;
				if (Array.isArray(v)) {
					stripped.add(v);
					v.forEach(strip);
				}
				if (!isPlainObject(v)) return;
				stripped.add(v);
				for (const k of HOLDS_VALUES) delete v[k];
				for (const k of ['oneOf', 'anyOf'])
					if (
						Array.isArray(v[k])
						&& v[k].some((x) => isPlainObject(x) && 'const' in x)
					)
						delete v[k];
				if (typeof v.$ref === 'string' && v.$ref.startsWith('#'))
					strip(atPointer(schema, v.$ref.slice(1)));
				Object.values(v).forEach(strip);
			};
			const walk = (v: unknown) => {
				if (Array.isArray(v)) return v.forEach(walk);
				if (!isPlainObject(v)) return;
				if (isPlainObject(v.properties))
					for (const [k, x] of Object.entries(v.properties))
						if (this.#fields.has(k)) strip(x);
				Object.values(v).forEach(walk);
			};
			walk(schema);
			return this.#inEach(schema) as Record<string, unknown>;
		});
	}

	/** Changes a JSON text as `change` says, and keeps it as written where that changes nothing. */
	#inJson(
		text: string,
		change: (value: Record<string, unknown>) => Record<string, unknown>
	): string | undefined {
		if (!this.any || !text.trim()) return text;
		let value: unknown;
		try {
			value = parseJson(text);
		} catch {
			return undefined;
		}
		if (!isPlainObject(value)) return stringify(this.#inEach(value), '\t');
		const before = stringify(value);
		const after = change(value);
		return stringify(after) === before ? text : `${stringify(after, '\t')}\n`;
	}
}

/** Gives a value to walk: a markdown file's parts as a plain object. */
const partsOf = (value: unknown): unknown =>
	value instanceof MarkdownDoc
		? {
				frontMatter: value.frontMatter,
				blocks: value.blocks.map((b) => {
					if (b.kind === 'data') return { value: partsOf(b.value) };
					return b.kind === 'table' ? { rows: b.rows } : {};
				})
			}
		: value;

/** Finds what a JSON pointer names. */
function atPointer(root: unknown, pointer: string): unknown {
	let v = root;
	for (const step of pointer.split('/').slice(1)) {
		const key = step.replaceAll('~1', '/').replaceAll('~0', '~');
		v = isPlainObject(v) || Array.isArray(v) ? (v as never)[key] : undefined;
	}
	return v;
}
