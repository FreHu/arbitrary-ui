// Keeps what names a masked field's values out of an aui file's options: the field's own options, and what
// is keyed by one of its values (an item's note, which the app keeps by the item's key). The data itself is
// masked in place (values/mask.ts). A value written anywhere else stays, a schema's too: a mask belongs to
// a field.
import {
	bareName,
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
import type { CellLooks } from '../infer/values/cell-looks';
import { openedText, REDACTED } from '../infer/values/mask';

/** Holds the shortest value taken for a key; digits alone take more, as `100` is many a thing's number. */
const SHORTEST = 3;
const SHORTEST_DIGITS = 5;

/** Lists the options that name a column's values: on a masked one they match nothing. */
const NAMES_VALUES = ['values', 'tones', 'icons', 'filter', 'range'] as const;

/** Holds the fields masks hide in the data an export writes, and their values, each with what shows for it. */
export class HiddenValues {
	/** Holds what shows for each hidden value, for what is keyed by one. */
	readonly #values = new Map<string, string>();
	/** Names the masked fields, those inside a list or object masked whole among them. */
	readonly #fields = new Set<string>();
	/** Marks a document masked whole: none of its options may list a value. */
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
			const steps = parsePattern(pattern) ?? [bareName(pattern)!.name];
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

	/** Leaves a masked column's formulas out of how its cells show: one may hold what the mask hides. */
	#withoutFormulas(cellLooks: CellLooks): CellLooks {
		const gone = new Set(
			cellLooks.patterns.flatMap((p) =>
				Object.entries(p).flatMap(([c, i]) =>
					this.#whole || this.#fields.has(c) ? [i] : []
				)
			)
		);
		return {
			...cellLooks,
			looks: cellLooks.looks.map((own, i) =>
				gone.has(i) && own.look?.formula !== undefined
					? {
							...own,
							look: { ...own.look, formula: undefined, relative: undefined }
						}
					: own
			)
		};
	}

	#inFieldOptions(pattern: string, options: unknown): unknown {
		if (!isPlainObject(options)) return options;
		const own = { ...options } as Record<string, unknown> & FieldOptions;
		const steps = parsePattern(pattern) ?? [bareName(pattern)!.name];
		if (this.#whole || steps.some((s) => this.#fields.has(s)))
			for (const option of NAMES_VALUES) delete own[option];
		if (own.cellLooks) own.cellLooks = this.#withoutFormulas(own.cellLooks);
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

	/**
	 * Changes an aui file's text as inOptions does, and keeps it as written where that changes nothing;
	 * undefined where it isn't JSON.
	 */
	inAuiText(text: string): string | undefined {
		if (!this.any || !text.trim()) return text;
		let value: unknown;
		try {
			value = parseJson(text);
		} catch {
			return undefined;
		}
		if (!isPlainObject(value)) return text;
		const before = stringify(value);
		const after = this.#inFile(value);
		return stringify(after) === before ? text : `${stringify(after, '\t')}\n`;
	}

	#inFile(raw: Record<string, unknown>): Record<string, unknown> {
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
