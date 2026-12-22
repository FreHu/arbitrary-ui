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
import { areObjectLists, listKey, type ListKeys } from './list-keys';
import { sharedNames, type SharedNames } from './match-items';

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
			const name = names?.names[0]?.[Number(step)];
			out.push(name === undefined || names!.placed.has(name) ? step : name);
			here = this.#into(here, step, names);
		}
		return { key: pathPattern(out), field: String(path.at(-1)) };
	}

	#top = (): Beside => ({ sides: this.#sides, path: [], named: [] });

	/** Names the items of the lists that stand beside each other, as the comparison does; undefined for what is no list of objects. */
	#namesAt({ sides, path, named }: Beside): SharedNames | undefined {
		const lists = sides.map((v) => (Array.isArray(v) ? (v as unknown[]) : []));
		if (!areObjectLists(lists)) return undefined;
		const rule = this.#rules?.(path, named);
		const key = listKey(lists, rule, () => this.#keys.guess(path));
		// Such items are told apart by nothing: only their place names one.
		if (rule?.match === 'position' || (key === undefined && rule?.unordered))
			return undefined;
		return sharedNames(lists, key, this.#keys.languages);
	}

	#into(
		{ sides, path, named }: Beside,
		step: string | number,
		names: SharedNames | undefined
	): Beside {
		const [a, b] = sides;
		const name = names?.names[0]?.[Number(step)];
		const other = name === undefined ? step : names!.names[1].indexOf(name);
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
				const byName = names?.names[0].indexOf(String(step)) ?? -1;
				const place = byName < 0 ? Number(step) : byName;
				// A key as text that no item has is another item's: it is gone.
				if (byName < 0 && names && typeof step !== 'number') return undefined;
				if (!(place < list.length)) return undefined;
				to = place;
			}
			here = this.#into(here, to, names);
		}
		return here;
	}
}
