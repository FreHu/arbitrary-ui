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

/** What a build adds to the app: kinds of value, so far. */
export interface Plugin {
	/** Unique: installing a name twice keeps the first. */
	name: string;
	values?: ValueKind[];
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
