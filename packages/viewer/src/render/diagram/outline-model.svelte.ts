import { stringify } from '@arbitrary-ui/core/infer/json';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { isBranch, leafText } from '@arbitrary-ui/core/infer/find';
import { EXPAND_LEVELS } from '../expand-levels';
import { sourceAt } from '@arbitrary-ui/core/infer/values/written-digits';
import type { Spellings } from '../../document/read';
import { toggleIn } from '../table/table-view';

/** Counts the items a list or object shows before "Show more", and how many each click adds. */
export const STEP = 100;
/** A top level this small opens its children too. */
export const SMALL_TOP = 20;
/** Longer values show this many characters until opened in full. */
export const LONG = 280;
/** Caps the levels of indent drawn; deeper lines indent no further, or they'd run off the pane. */
export const MAX_INDENT = 48;

export interface Line {
	/** Holds a short, unique id: the parent's number and the key. */
	id: string;
	parent?: Line;
	depth: number;
	key?: string | number;
	value: unknown;
	/** Holds the value as written in the text, where it reads as another. */
	spelled?: string;
	/** Counts entries, for an object or list with any. */
	size: number;
	opened: boolean;
}
export interface More {
	more: true;
	id: string;
	of: object;
	depth: number;
	limit: number;
	left: number;
}

/** Counts the entries an object or list has; 0 for anything else. */
export function sizeOf(v: unknown) {
	if (!isBranch(v)) return 0;
	return Array.isArray(v) ? v.length : Object.keys(v).length;
}

/** Returns an object's or list's first `limit` entries. */
export function firstEntries(
	v: object,
	limit: number
): [string | number, unknown][] {
	if (Array.isArray(v))
		return v.slice(0, limit).map((x, i) => [i, x] as [number, unknown]);
	return Object.keys(v)
		.slice(0, limit)
		.map((k) => [k, (v as Record<string, unknown>)[k]]);
}

function childAt(v: unknown, segment: string | number): unknown {
	if (!isBranch(v)) return undefined;
	if (Array.isArray(v)) return v[Number(segment)];
	return Object.hasOwn(v, segment)
		? (v as Record<string, unknown>)[segment]
		: undefined;
}

const indexIn = (v: object, segment: string | number) =>
	Array.isArray(v) ? Number(segment) : Object.keys(v).indexOf(String(segment));

/** Gives a line's path from the document's root, put together only when asked for. */
export function pathOf(line: Line): Path {
	const path: (string | number)[] = [];
	for (let l: Line | undefined = line; l?.parent; l = l.parent)
		path.push(l.key!);
	return path.reverse();
}

/** Writes a line's value: as written in the text where it reads as another, a string in quotes. */
export const lineText = ({ value, spelled }: Line) =>
	spelled !== undefined && typeof value !== 'string'
		? spelled
		: shownText(spelled ?? value);

/** Writes a value with nothing to open with core's leafText, a string quoted and an empty object or list as in JSON. */
export function shownText(v: unknown) {
	if (typeof v === 'string') return stringify(v);
	// A function, a symbol or undefined has no JSON: its kind stands in.
	return (
		leafText(v)
		?? (typeof v === 'function' || typeof v === 'symbol' || v === undefined
			? typeof v
			: stringify(v))
	);
}

/**
 * Works out which lines the outline draws, from the document and which of its objects and lists are
 * open. Lines come from a stack rather than recursion, and each is named by a short id rather than
 * its whole path, so a document nested thousands of levels deep, opened all the way, neither
 * overflows the call stack nor fills memory with paths.
 */
export class OutlineModel {
	/** Holds opened objects and lists. A parsed document holds no object twice, so each is one place. */
	readonly open = new SvelteSet<object>();
	/** Holds how many entries an opened object or list shows; STEP when it isn't here. */
	readonly shown = new SvelteMap<object, number>();
	/** Holds long values shown in full, by line id. */
	readonly full = new SvelteSet<string>();
	/** Holds the line under the pointer, by its place in `lines`. */
	hover = $state<number>();

	/**
	 * Holds spellings already read, by object and how many entries were asked for. A cache, not state:
	 * filled while the lines are worked out, so it must not make them work out again.
	 */
	#written = new WeakMap<
		object,
		Map<number, Map<string, string> | undefined>
	>();
	/** Holds a number for each object and list, for short line ids. */
	#ids = new WeakMap<object, number>();
	#nextId = 1;

	readonly #value: () => unknown;
	readonly #spellings: () => Spellings | undefined;

	/** Takes the document and the spelling callback as functions, so the lines follow them as they change. */
	constructor(
		value: () => unknown,
		spellings: () => Spellings | undefined = () => undefined
	) {
		this.#value = value;
		this.#spellings = spellings;
	}

	#idOf(o: object) {
		let id = this.#ids.get(o);
		if (id === undefined) this.#ids.set(o, (id = this.#nextId++));
		return id;
	}

	/** Starts a new document closed again, its top level open. */
	reset(v: unknown) {
		this.open.clear();
		this.shown.clear();
		this.full.clear();
		this.#written = new WeakMap();
		this.#ids = new WeakMap();
		if (!isBranch(v)) return;
		this.open.add(v);
		if (sizeOf(v) <= SMALL_TOP)
			for (const [, child] of firstEntries(v, SMALL_TOP))
				if (sizeOf(child)) this.open.add(child as object);
	}

	/** Finds how the values of an object's shown entries are written, if any of them has a value of its own. */
	#spellingsOf(line: Line, limit: number) {
		const spellings = this.#spellings();
		if (!spellings) return undefined;
		const o = line.value as object;
		let byLimit = this.#written.get(o);
		// Part of the cache above, not state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		if (!byLimit) this.#written.set(o, (byLimit = new Map()));
		if (!byLimit.has(limit)) {
			const values = firstEntries(o, limit).some(([, v]) => !isBranch(v));
			byLimit.set(limit, values ? spellings(pathOf(line), limit) : undefined);
		}
		return byLimit.get(limit);
	}

	/** Lists every line to draw, in order: a stack of what is still to visit, last pushed first out. */
	readonly lines = $derived.by(() => {
		const value = this.#value();
		const out: (Line | More)[] = [];
		const size = sizeOf(value);
		const todo: (Line | More)[] = [
			{
				id: '0:',
				depth: 0,
				value,
				size,
				opened: size > 0 && this.open.has(value as object)
			}
		];
		while (todo.length) {
			const line = todo.pop()!;
			out.push(line);
			if ('more' in line || !line.opened) continue;
			const o = line.value as object;
			const id = this.#idOf(o);
			const limit = this.shown.get(o) ?? STEP;
			const spelled = this.#spellingsOf(line, limit);
			const children: (Line | More)[] = firstEntries(o, limit).map(([k, v]) => {
				const size = sizeOf(v);
				return {
					id: `${id}:${k}`,
					parent: line,
					depth: line.depth + 1,
					key: k,
					value: v,
					spelled: spelled?.get(String(k)) ?? sourceAt(o, k)?.text,
					size,
					opened: size > 0 && this.open.has(v as object)
				};
			});
			if (line.size > limit)
				children.push({
					more: true,
					id: `${id}+`,
					of: o,
					depth: line.depth + 1,
					limit,
					left: line.size - limit
				});
			for (let i = children.length - 1; i >= 0; i--) todo.push(children[i]);
		}
		return out;
	});

	lineById(id: string | undefined) {
		return this.lines.find((l): l is Line => !('more' in l) && l.id === id);
	}

	/**
	 * Yields the objects and lists below `v`, as far as each one's shown entries reach, `v` included;
	 * given `levels`, only that many levels down from `v`.
	 */
	*#below(v: unknown, levels = Infinity) {
		const todo: [unknown, number][] = [[v, 0]];
		while (todo.length) {
			const [o, level] = todo.pop()!;
			if (!sizeOf(o) || level >= levels) continue;
			yield o as object;
			for (const [, child] of firstEntries(
				o as object,
				this.shown.get(o as object) ?? STEP
			))
				todo.push([child, level + 1]);
		}
	}

	/** Opens `v` and what is below it, EXPAND_LEVELS levels down at most. */
	expandAll(v: unknown) {
		for (const o of this.#below(v, EXPAND_LEVELS)) this.open.add(o);
	}

	/** Closes `v` and everything below it, however deep. */
	collapseAll(v: unknown) {
		for (const o of this.#below(v)) this.open.delete(o);
	}

	/** Opens or closes a line's object or list. */
	toggle(line: Line) {
		toggleIn(this.open, line.value as object);
	}

	/** Shows a long value in full, or cut again. */
	toggleFull(id: string) {
		toggleIn(this.full, id);
	}

	/** Adds STEP entries to what a "Show more" line's object or list shows. */
	showMore(line: More) {
		this.shown.set(line.of, line.limit + STEP);
	}

	/** Does what Enter does on a line: pages on a "Show more", opens or closes a branch, else shows a long value in full. */
	activate(line: Line | More) {
		if ('more' in line) this.showMore(line);
		else if (line.size > 0) this.toggle(line);
		else this.toggleFull(line.id);
	}

	/** Finds the place in `lines` of the parent of the line at `i`: the nearest earlier line of a lower depth; -1 for none. */
	parentIndex(i: number) {
		const depth = this.lines[i].depth;
		let parent = i - 1;
		while (parent >= 0 && this.lines[parent].depth >= depth) parent--;
		return parent;
	}

	/**
	 * Finds the guide to light up for the hovered line: its own children's when it is opened, else its
	 * parent's. A block's lines follow its own line without a gap, so it runs until the depth
	 * drops back.
	 */
	readonly lit = $derived.by(() => {
		const { lines, hover } = this;
		if (hover === undefined || !lines[hover]) return undefined;
		const here = lines[hover];
		let owner = hover;
		if ('more' in here || !here.opened)
			while (owner > 0 && lines[owner].depth >= here.depth) owner--;
		const depth = lines[owner].depth;
		// Past the drawn indent the guides stop, and there's none to light.
		if (depth >= MAX_INDENT) return undefined;
		let to = owner + 1;
		while (to < lines.length && lines[to].depth > depth) to++;
		return {
			from: owner + 1,
			to,
			column: depth
		};
	});

	/**
	 * Walks `path` through the document as far as it goes; `each` gets every object or list on the
	 * way and the entry's position in it. Returns the id of the line it ends on.
	 */
	walk(path: Path, each?: (o: object, at: number) => void) {
		let node: unknown = this.#value();
		let id = '0:';
		for (const segment of path) {
			if (!isBranch(node)) break;
			const at = indexIn(node, segment);
			if (at < 0 || at >= sizeOf(node)) break;
			each?.(node, at);
			id = `${this.#idOf(node)}:${Array.isArray(node) ? at : String(segment)}`;
			node = childAt(node, segment);
		}
		return id;
	}

	/** Opens the way to `path` and pages far enough, as far as it runs through the document. Returns the id of the line it ends on. */
	reveal(path: Path) {
		return this.walk(path, (o, at) => {
			this.open.add(o);
			if (at >= (this.shown.get(o) ?? STEP))
				this.shown.set(o, Math.ceil((at + 1) / STEP) * STEP);
		});
	}
}
