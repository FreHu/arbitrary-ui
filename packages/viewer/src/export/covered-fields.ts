// Names the fields of a file that its options hide or mask, as the page heads them: what whoever sends it should know.
import {
	optionsAt,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { placedOptions } from '@arbitrary-ui/core/infer/as-shown';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { fieldLabel } from '../render/field-label';

/** Holds the headings of the fields a file has that are hidden, still in it, and of those masked. */
export interface CoveredFields {
	hidden: string[];
	masked: string[];
}

/** Remembers the fields looked at, by their way from the top, every item of a list as one: rows share their fields. */
interface Seen {
	done?: boolean;
	in: Map<string, Seen>;
}

/** Finds the fields of `value` that `options` hide or mask, each once. */
export function coveredFields(
	value: unknown,
	options: AuiOptions,
	keys: FormatOptions['keys']
): CoveredFields {
	const hidden = new Set<string>();
	const masked = new Set<string>();
	const out = () => ({ hidden: [...hidden], masked: [...masked] });
	if (!Object.values(options).some((o) => o.hidden || o.mask)) return out();
	const s = {
		auiOptions: placedOptions(value, options),
		format: { keys }
	};
	const path: (string | number)[] = [];
	const walk = (v: unknown, holder: unknown, seen: Seen) => {
		const at = path as Path;
		if (!seen.done) {
			seen.done = true;
			const o = typeof path.at(-1) === 'string' ? optionsAt(s, at) : undefined;
			if (o?.mask) masked.add(String(fieldLabel(s, at, holder)));
			else if (o?.hidden) hidden.add(String(fieldLabel(s, at, holder)));
		}
		if (v === null || typeof v !== 'object') return;
		const list = Array.isArray(v);
		for (const [k, x] of list ? v.entries() : Object.entries(v)) {
			const key = list ? '' : String(k);
			let next = seen.in.get(key);
			if (!next) seen.in.set(key, (next = { in: new Map() }));
			path.push(k);
			walk(x, v, next);
			path.pop();
		}
	};
	if (value instanceof MarkdownDoc) {
		/** Walks a part of the text at its place in the document: its blocks' own fields are no data. */
		const part = (at: Path, v: unknown) => {
			path.push(...at);
			walk(v, undefined, { done: true, in: new Map() });
			path.length = 0;
		};
		part(['frontMatter'], value.frontMatter);
		for (const [i, b] of value.blocks.entries())
			if (b.kind === 'data') part(['blocks', i, 'value'], b.value);
			else if (b.kind === 'table') part(['blocks', i, 'rows'], b.rows);
	} else walk(value, undefined, { done: true, in: new Map() });
	return out();
}
