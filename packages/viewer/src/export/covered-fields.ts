// Names the fields of a file that the page doesn't show though the file holds them, and those its options mask, as the
// page heads them: what whoever sends it should know.
import {
	optionsAt,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { placedOptions, wholeMasked } from '@arbitrary-ui/core/infer/as-shown';
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { unseenColumns } from '../report';
import { fieldLabel } from '../render/field-label';

/** Holds the headings of the fields a file has that are hidden, still in it, and of those masked. */
export interface CoveredFields {
	hidden: string[];
	masked: string[];
	/** Says a mask covers the whole file: no field of it is named. */
	whole?: true;
	/** Says a list shows as tiles, which leave out all but names and pictures. */
	tiles?: boolean;
}

/** Says what a value is shown by. */
export interface ShownBy {
	auiOptions: AuiOptions;
	schemaOptions?: AuiOptions;
	format?: FormatOptions;
	/** Says where the value sits in the document the options are for. */
	path?: Path;
	/** Says it was read from a log, whose rare fields show. */
	log?: boolean;
}

/** Remembers the fields looked at, by their way from the top, every item of a list as one: rows share their fields. */
interface Seen {
	done?: boolean;
	/** Holds its heading, for one that is hidden and has held nothing so far. */
	hidden?: string;
	in: Map<string, Seen>;
}

/**
 * Finds the fields of `value` the page doesn't show, each once: the columns its tables leave out (unseenColumns) and
 * those hidden elsewhere, in an object or in a cell; and the fields a mask covers.
 */
export function coveredFields(
	value: unknown,
	{ auiOptions, schemaOptions, format = {}, path: top = [], log }: ShownBy
): CoveredFields {
	if (wholeMasked(auiOptions)) return { hidden: [], masked: [], whole: true };
	const hidden = new Set<string>();
	const masked = new Set<string>();
	const s = {
		auiOptions: placedOptions(value, auiOptions, top),
		schemaOptions,
		format
	};
	const path: (string | number)[] = [...top];
	const covers = [auiOptions, schemaOptions ?? {}].some((options) =>
		Object.values(options).some((o) => o.hidden || o.mask)
	);
	const walk = (v: unknown, holder: unknown, seen: Seen) => {
		const at = path as Path;
		if (!seen.done) {
			seen.done = true;
			const o = typeof path.at(-1) === 'string' ? optionsAt(s, at) : undefined;
			if (o?.mask) masked.add(String(fieldLabel(s, at, holder)));
			else if (o?.hidden) seen.hidden = String(fieldLabel(s, at, holder));
		}
		// One that is empty wherever it is has nothing to warn of.
		if (seen.hidden !== undefined && !isEmpty(v)) {
			hidden.add(seen.hidden);
			seen.hidden = undefined;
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
	if (!covers) {
		// No field but a table's column goes unseen.
	} else if (value instanceof MarkdownDoc) {
		/** Walks a part of the text at its place in the document: its blocks' own fields are no data. */
		const part = (at: Path, v: unknown) => {
			path.push(...at);
			walk(v, undefined, { done: true, in: new Map() });
			path.length = top.length;
		};
		part(['frontMatter'], value.frontMatter);
		for (const [i, b] of value.blocks.entries())
			if (b.kind === 'data') part(['blocks', i, 'value'], b.value);
			else if (b.kind === 'table') part(['blocks', i, 'rows'], b.rows);
	} else walk(value, undefined, { done: true, in: new Map() });
	const unseen = unseenColumns(value, auiOptions, {
		format,
		schemaOptions,
		at: top,
		log
	});
	return {
		hidden: [...new Set([...unseen.columns, ...hidden])].filter(
			(f) => !masked.has(f)
		),
		masked: [...masked],
		tiles: unseen.tiles
	};
}
