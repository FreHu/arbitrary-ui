import type { Hint } from './infer/hints';
import type { Formatted, FormatOptions } from './infer/values';

/** Where a value sits, for a plugin deciding what it is. */
export interface ValueContext {
	/** The key's words, lowercased: `trackAudioUrl` → track, audio, url. */
	words: string[];
	/** The object holding the value. */
	parent: unknown;
	o: FormatOptions;
	hint: Hint | undefined;
}

/**
 * A kind of value a plugin recognises. What it returns may be a kind of its own, which the
 * viewer shows with the component the plugin gives for it, or a built-in one ('plain', 'number'…).
 */
export interface ValueKind {
	/** The kind's name: what a `format` hint asks for it by (with `hinted`), and its component's key. */
	kind: string;
	/** Claims a non-empty string, after markdown and images, before dates, durations and links. */
	string?(s: string, c: ValueContext): Formatted | undefined;
	/** Claims a finite number, after money, units, bitrates, counts and percentages. */
	number?(n: number, c: ValueContext): Formatted | undefined;
	/** The value under `"format": kind`; undefined shows it as guessed. */
	hinted?(value: unknown, c: ValueContext): Formatted | undefined;
	/** Too big for a table's column: a glimpse in the cell, all of it in the row below. */
	opensBelow?: boolean;
}

/** Where a structure sits, for a plugin deciding whether to draw it. */
export interface StructureContext {
	key: string | undefined;
	/** The object or list holding it. */
	parent: unknown;
	hint: Hint | undefined;
}

/**
 * A way to draw a structure (a list, an object): a piano roll of notes, a playlist of rows.
 * What it recognises (its model) goes to the component the plugin gives under `name`.
 */
export interface StructureView<Model = unknown> {
	/** Its component's key, and what a `view` hint asks for it by (with `hinted`). */
	name: string;
	/** Recognised in data whose hints ask for no view. */
	detect?(value: unknown, c: StructureContext): Model | undefined;
	/** Under `"view": name`; undefined shows the structure as detected. */
	hinted?(value: unknown, c: StructureContext): Model | undefined;
	/** For the hints editor: what `"view": name` does. */
	description?: string;
	/** Drawn above the data, which stays below it, or in place of it. */
	placement: 'above' | 'instead';
}

/** What a build adds to the app: kinds of value, and ways to draw structures. */
export interface Plugin {
	/** Unique: installing a name twice keeps the first. */
	name: string;
	values?: ValueKind[];
	// Each plugin's own model type: the viewer hands it back to the plugin's component unread.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	views?: StructureView<any>[];
}

const installed: Plugin[] = [];

/** Turns plugins on for everything on the page; a host calls it once, before showing anything. */
export function install(...plugins: Plugin[]) {
	for (const p of plugins)
		if (!installed.some((q) => q.name === p.name)) installed.push(p);
}

/** Turns a plugin off again: for specs that check the app without it. */
export function uninstall(name: string) {
	const i = installed.findIndex((p) => p.name === name);
	if (i >= 0) installed.splice(i, 1);
}

export const plugins = (): readonly Plugin[] => installed;

export const valueKinds = (): ValueKind[] =>
	installed.flatMap((p) => p.values ?? []);

export const structureViews = (): StructureView[] =>
	installed.flatMap((p) => p.views ?? []);

/**
 * The first installed view that draws the structure: the one its `view` hint names, or, with no
 * hint asking for a view, one that recognises it.
 */
export function structureViewOf(
	value: unknown,
	c: StructureContext
): { view: StructureView; model: unknown } | undefined {
	const asked = c.hint?.view;
	const asIs = !asked || asked === 'auto';
	for (const view of structureViews()) {
		if (!asIs && asked !== view.name) continue;
		const model = asIs ? view.detect?.(value, c) : view.hinted?.(value, c);
		if (model !== undefined) return { view, model };
	}
	return undefined;
}
