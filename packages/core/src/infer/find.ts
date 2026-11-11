import { fold } from './fold';
import type { Path } from './hints';

export interface Found {
	/** Where each match is, in document order, up to the number asked for. */
	paths: Path[];
	/** How many there are in all. */
	total: number;
}

interface Frame {
	value: unknown;
	key?: string | number;
	parent?: Frame;
}

export const isBranch = (v: unknown): v is object =>
	typeof v === 'object' && v !== null && !(v instanceof Date);

/** A value that isn't an object or list, as text to search. */
export function leafText(v: unknown): string | undefined {
	if (typeof v === 'string') return v;
	if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean')
		return String(v);
	if (v === null) return 'null';
	if (v instanceof Date) return v.toISOString();
	return undefined;
}

function pathOf(frame: Frame): Path {
	const path: (string | number)[] = [];
	for (let f: Frame | undefined = frame; f?.parent; f = f.parent)
		path.push(f.key!);
	return path.reverse();
}

/**
 * Every place in a document whose key or value holds `query`, as search compares text (`fold`:
 * case, accents and width aside). Walked with a stack, not by recursion, so depth costs nothing;
 * paths are put together only for the first `keep` matches.
 */
export function findInDocument(
	value: unknown,
	query: string,
	keep = 10_000
): Found {
	const search = new DocumentSearch(value, query, keep);
	search.run(Infinity);
	return search.found;
}

/**
 * `findInDocument` a slice at a time: `run` works until the deadline and says whether it's done,
 * so a search over a million values never holds the page, and one typed over is dropped.
 */
export class DocumentSearch {
	readonly found: Found = { paths: [], total: 0 };
	readonly #q: string;
	readonly #keep: number;
	readonly #todo: Frame[];

	constructor(value: unknown, query: string, keep = 10_000) {
		this.#q = fold(query);
		this.#keep = keep;
		this.#todo = this.#q ? [{ value }] : [];
	}

	get done() {
		return !this.#todo.length;
	}

	/** Searches on until `deadline` (a `performance.now()` time); true once it's through. */
	run(deadline: number): boolean {
		const todo = this.#todo;
		const q = this.#q;
		const found = this.found;
		const keep = this.#keep;
		for (let n = 0; todo.length; n++) {
			// The clock read once per thousand values: reading it costs more than a value.
			if (n % 1024 === 1023 && performance.now() > deadline) return false;
			this.#step(todo, q, found, keep);
		}
		return true;
	}

	#step(todo: Frame[], q: string, found: Found, keep: number) {
		const frame = todo.pop()!;
		const { value: v, key } = frame;
		const text = isBranch(v) ? undefined : leafText(v);
		const hit =
			(typeof key === 'string' && fold(key).includes(q))
			|| (text !== undefined && fold(text).includes(q));
		if (hit && found.total++ < keep) found.paths.push(pathOf(frame));
		if (!isBranch(v)) return;
		// Pushed last first, so they come off the stack in the document's order.
		if (Array.isArray(v))
			for (let i = v.length - 1; i >= 0; i--)
				todo.push({ value: v[i] as unknown, key: i, parent: frame });
		else {
			const keys = Object.keys(v);
			for (let i = keys.length - 1; i >= 0; i--)
				todo.push({
					value: (v as Record<string, unknown>)[keys[i]],
					key: keys[i],
					parent: frame
				});
		}
	}
}
