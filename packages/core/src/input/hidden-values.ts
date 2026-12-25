// Keeps what names a masked field's values out of an aui file's options and a schema: the field's own
// options and examples, and what is keyed by one of its values (an item's note). The data itself is
// masked in place (values/mask.ts). A value written anywhere else stays: a mask belongs to a field.
import {
	parsePattern,
	type AuiFile,
	type AuiOptions,
	type FieldOptions
} from '../infer/aui';
import { fileSettings, ROOT_KEY } from '../infer/file-settings';
import { isPlainObject } from '../infer/guards';
import { parseJson, stringify } from '../infer/json';
import { MarkdownDoc } from '../infer/markdown';
import { setOwn } from '../infer/record';
import { openedText, REDACTED } from '../infer/values/mask';

/** Holds the shortest value taken for a key; digits alone take more, as `100` is many a thing's number. */
const SHORTEST = 3;
const SHORTEST_DIGITS = 5;

/** Lists the options that name a column's values: on a masked one they match nothing. */
const NAMES_VALUES = ['values', 'tones', 'icons', 'filter', 'range'] as const;
/** Lists the parts of a schema that hold a field's values. */
const HOLDS_VALUES = ['examples', 'example', 'default', 'const', 'enum'];

/** Holds the fields masks hide in the data an export writes, and their values, each with what shows for it. */
export class HiddenValues {
	/** Holds what shows for each hidden value, for what is keyed by one. */
	readonly #values = new Map<string, string>();
	/** Names the masked fields, those inside a list or object masked whole among them. */
	readonly #fields = new Set<string>();
	/** Marks a document masked whole: none of its options or schema may list a value. */
	#whole = false;

	/** Adds what masking `value` into `shown` hid. */
	add(value: unknown, shown: unknown) {
		if (value === shown) return;
		const parts = partsOf(value);
		if (typeof shown === 'string' && typeof parts === 'object')
			this.#whole = true;
		this.#compare(parts, partsOf(shown), undefined);
	}

	/** Adds the fields `auiOptions` mask: what lists their values goes, though this data has none of them. */
	addFields(auiOptions: AuiOptions) {
		for (const [pattern, { mask }] of Object.entries(auiOptions)) {
			const steps = parsePattern(pattern) ?? [pattern.trim()];
			const field = steps.findLast((s) => s !== '*' && !/^\d+$/.test(s));
			if (!mask) continue;
			if (field !== undefined) this.#fields.add(field);
			else if (!steps.length) this.#whole = true;
		}
	}

	/** Adds what `other` holds. */
	addAll(other: HiddenValues) {
		this.#whole ||= other.#whole;
		for (const f of other.#fields) this.#fields.add(f);
		for (const [value, mask] of other.#values) this.#values.set(value, mask);
	}

	/** Tells whether any mask is set, or hid something. */
	get any(): boolean {
		return this.#whole || this.#fields.size > 0 || this.#values.size > 0;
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
			for (const [k, x] of Object.entries(v)) {
				this.#fields.add(k);
				this.#hide(x, REDACTED);
			}
			return;
		}
		if (!['string', 'number', 'bigint'].includes(typeof v)) return;
		// A text that holds JSON, as the app opens it: its values are hidden with it.
		if (typeof v === 'string') this.#hide(openedText(v)?.parts, REDACTED);
		const text = String(v).trim();
		const least = /^[\d.,\s]+$/.test(text) ? SHORTEST_DIGITS : SHORTEST;
		if (text.length >= least && text !== mask) this.#values.set(text, mask);
	}

	/** Leaves out of options what names a masked column's values, and writes the mask for a key that is one. */
	inOptions<T extends AuiFile | AuiOptions>(options: T): T {
		if (!this.any) return options;
		const out: Record<string, unknown> = {};
		for (const [pattern, own] of Object.entries(options))
			setOwn(out, pattern, this.#inFieldOptions(pattern, own));
		return out as T;
	}

	/** Gives `entries` with each key that is a hidden value written as its mask, each value as `change` says. */
	#byKey(
		entries: object,
		change: (value: unknown) => unknown = (v) => v
	): Record<string, unknown> {
		const out: Record<string, unknown> = {};
		for (const [k, x] of Object.entries(entries))
			setOwn(out, this.#values.get(k.trim()) ?? k, change(x));
		return out;
	}

	#inFieldOptions(pattern: string, options: unknown): unknown {
		if (!isPlainObject(options)) return options;
		const own = { ...options } as Record<string, unknown> & FieldOptions;
		const steps = parsePattern(pattern) ?? [pattern.trim()];
		if (this.#whole || steps.some((s) => this.#fields.has(s)))
			for (const option of NAMES_VALUES) delete own[option];
		if (isPlainObject(own.notes)) own.notes = this.#byKey(own.notes) as never;
		if (isPlainObject(own.expected))
			own.expected = this.#byKey(own.expected, (changes) =>
				Object.fromEntries(
					Object.entries(changes as object).filter(
						([f]) => !this.#whole && !this.#fields.has(f)
					)
				)
			) as never;
		return own;
	}

	/** Changes an aui file's text as inOptions does; undefined where it isn't JSON. */
	inAuiText(text: string): string | undefined {
		return this.#inJson(text, (raw) => {
			const { files } = fileSettings(raw);
			const own = this.inOptions(raw as AuiOptions);
			if (!Array.isArray(files)) return own;
			return {
				...own,
				[ROOT_KEY]: {
					...own[ROOT_KEY],
					files: files.map((entry: unknown) =>
						isPlainObject(entry) ? this.inOptions(entry as AuiOptions) : entry
					)
				}
			};
		});
	}

	/** Leaves what lists a masked field's values out of a schema's text; undefined where it isn't JSON. */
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
			if (this.#whole) strip(schema);
			else walk(schema);
			return schema;
		});
	}

	/** Changes a JSON text's object as `change` says, and keeps it as written where that changes nothing. */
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
		if (!isPlainObject(value)) return text;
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
