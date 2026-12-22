// Finds which value of two files opened together each expected change means. An entry is kept under the path of
// what holds the value (`$.lines["1"]`), a list's item by its key as text, or by its place in the first
// file as a bare number (`$.lines[1]`). It names one item: entries written before keys were quoted hold a number
// as a key too, so an item with that key goes before one at that place.
import {
	pathPattern,
	patternPath,
	type ExpectedChange,
	type ExpectedChanges,
	type Path
} from './aui';
import type { CompareRules } from './compare';
import { sameCellValue, type MissedChange } from './diff';
import { isPlainObject } from './guards';
import { stringify } from './json';
import { pairLists, type ListKeys, type PairedLists } from './list-keys';

/** Holds where an expected change is kept: the place that holds the value, as written, and its field. */
export interface ExpectedPlace {
	key: string;
	field: string;
}

/** Holds two values that stand beside each other on the way to an expected change, and the path to the first. */
interface Beside {
	sides: readonly [unknown, unknown];
	path: Path;
	named: Path;
}

const child = (v: unknown, k: string | number): unknown => {
	if (Array.isArray(v)) return v[Number(k)];
	return isPlainObject(v) && Object.hasOwn(v, k) ? v[k] : undefined;
};

/** Finds an item by its place in the first list; undefined where nothing names the items. */
const itemAt = (names: PairedLists | undefined, step: string | number) =>
	names && [...names.items].find(([, [i]]) => i === Number(step));

export class ExpectedPlaces {
	readonly #sides: readonly [unknown, unknown];
	readonly #rules: CompareRules | undefined;
	readonly #keys: ListKeys;
	/** Holds the entries by the path of the value each means, its items by their place in the first side. */
	readonly #at = new Map<
		string,
		(ExpectedPlace & ExpectedChange & { now: unknown; label: string[] })[]
	>();
	/** Holds what each value an entry means is in the first side, by the same path. */
	readonly #before = new Map<string, unknown>();

	constructor(
		expected: ExpectedChanges | undefined,
		sides: readonly [unknown, unknown],
		rules: CompareRules | undefined,
		keys: ListKeys
	) {
		this.#sides = sides;
		this.#rules = rules;
		this.#keys = keys;
		for (const [key, fields] of Object.entries(expected ?? {})) {
			const steps = patternPath(key);
			const holds = steps && this.#find(steps);
			if (!holds) continue;
			const [a, b] = holds.sides;
			for (const [field, change] of Object.entries(fields)) {
				const at = stringify([...holds.path, field]);
				const here = this.#at.get(at) ?? [];
				const label = [...holds.named, field].map(String);
				here.push({ ...change, key, field, label, now: child(b, field) });
				this.#at.set(at, here);
				this.#before.set(at, child(a, field));
			}
		}
	}

	/** Finds the entry for the value at `path`, its items by their place in the first side, that starts at what it was. */
	at(
		path: Path,
		before: unknown
	): (ExpectedPlace & ExpectedChange) | undefined {
		return this.#at
			.get(stringify(path.map((p, i) => (i < path.length - 1 ? p : String(p)))))
			?.find((e) => sameCellValue(before, e.from));
	}

	/**
	 * Lists the entries whose change didn't happen: the value starts at what it was to change from, and is
	 * something else now than expected, or still the same.
	 */
	missed(): MissedChange[] {
		return [...this.#at].flatMap(([at, entries]) => {
			const e = entries.find((x) =>
				sameCellValue(this.#before.get(at), x.from)
			);
			return e && !sameCellValue(e.now, e.to) ? [e] : [];
		});
	}

	/** Says where to keep an expected change of the value at `path`: an item with a key by its key, as text. */
	place(path: Path): ExpectedPlace {
		const out: (string | number)[] = [];
		let here = this.#top();
		for (const step of path.slice(0, -1)) {
			const names = this.#namesAt(here);
			const name = itemAt(names, step)?.[0];
			out.push(name === undefined || names!.placed.has(name) ? step : name);
			here = this.#into(here, step, names);
		}
		return { key: pathPattern(out), field: String(path.at(-1)) };
	}

	#top = (): Beside => ({ sides: this.#sides, path: [], named: [] });

	/** Pairs the items of the lists that stand beside each other, as the comparison does; undefined where only their place, or nothing, names one. */
	#namesAt({ sides, path, named }: Beside): PairedLists | undefined {
		const lists = sides.map((v) => (Array.isArray(v) ? (v as unknown[]) : []));
		const pairs = pairLists(lists, this.#rules?.(path, named), {
			path,
			named,
			keys: this.#keys
		});
		return pairs.by === 'name' ? pairs : undefined;
	}

	#into(
		{ sides, path, named }: Beside,
		step: string | number,
		names: PairedLists | undefined
	): Beside {
		const [a, b] = sides;
		const [name, at] = itemAt(names, step) ?? [];
		const other = at ? (at[1] ?? -1) : step;
		return {
			sides: [child(a, step), child(b, other)],
			path: [...path, step],
			named: [...named, name ?? step]
		};
	}

	/** Finds what an entry's path means in both sides, its items by their place in the first; undefined where it means none. */
	#find(steps: Path): Beside | undefined {
		let here = this.#top();
		for (const step of steps) {
			const names = this.#namesAt(here);
			const list = Array.isArray(here.sides[0]) ? here.sides[0] : undefined;
			let to: string | number = String(step);
			if (list) {
				const named = [...(names?.items ?? [])].find(
					([name, [i]]) => name === String(step) && i !== undefined
				);
				const place = named?.[1][0] ?? Number(step);
				// A key as text that no item has is another item's: it is gone.
				if (!named && names && typeof step !== 'number') return undefined;
				if (!(place < list.length)) return undefined;
				to = place;
			}
			here = this.#into(here, to, names);
		}
		return here;
	}
}
