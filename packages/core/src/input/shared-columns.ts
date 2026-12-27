// Works out how the columns of two tables compared show. A diff of two files shows both files' values in
// one column, formatted one way, so what each file says of a column (its own aui file, or the file itself:
// a CSV's decimals, a log's level names) is made into one set of options here. Where they disagree on what
// a value means, neither applies: a dollar amount never shows in the other file's euros.
import {
	mergeAui,
	parsePattern,
	pathPattern,
	resolveOptions,
	rootPattern,
	canonical,
	EACH,
	type AuiFile,
	type AuiOptions
} from '../infer/aui';
import { isPlainObject } from '../infer/guards';
import { stringify } from '../infer/json';
import { setOwn } from '../infer/record';
import { t } from '../i18n/language.svelte';
import type { FileProblem } from './sidecar-options';

/** Holds a table compared: its rows, and what is said of them, patterns starting at the file. */
export interface ComparedTable {
	/** Names the data file. */
	name: string;
	rows: readonly unknown[];
	/** Holds what the file states itself (Parsed.comments, ReadFile.auiOptions). */
	stated: AuiFile;
	/** Holds what its own aui file says, and that file's name. */
	own?: { name: string; file: AuiFile };
}

type Written = AuiFile[string];
type OptionName = keyof Written;

/**
 * Lists the options that say what a value is, not how it is worded. One that a single file sets isn't
 * taken for the other file's values, which may be something else.
 */
const MEANING = new Set<OptionName>([
	'currency',
	'convert',
	'sourceUnit',
	'multiplier',
	'sourceZone',
	'sourceClock'
]);

/** Lists the options that say how a file's text reads: read already, they say nothing of the values compared. */
const READ = new Set<OptionName>(['sourceLocale', 'sourceDecimalSeparator']);
/** Lists the options that apply when one file sets them, and not when two set them differently. */
const AGREED = new Set<OptionName>(['format', 'separator']);

/** Counts the decimals a number needs to show whole. */
const decimalsOf = (n: number) => /\.(\d+)$/.exec(String(n))?.[1].length ?? 0;

/** Lists the values at a pattern's segments below `v`, `*` any key or item, blanks left out. */
function* valuesAt(v: unknown, segments: readonly string[]): Generator {
	if (!segments.length) {
		if (v !== undefined && v !== null && v !== '') yield v;
		return;
	}
	const [first, ...rest] = segments;
	if (first === '*') {
		if (Array.isArray(v) || isPlainObject(v))
			for (const x of Object.values(v)) yield* valuesAt(x, rest);
	} else if (isPlainObject(v) && Object.hasOwn(v, first))
		yield* valuesAt(v[first], rest);
}

/** Moves options written for a file onto its columns: each by the path of a field in every row, the most specific last. */
function onColumns(file: AuiFile, rows: readonly unknown[]): AuiFile {
	const byName: AuiFile[] = [];
	const byPath: AuiFile[] = [];
	for (const [pattern, written] of Object.entries(file)) {
		const options = { ...written };
		// A rule applies to the whole comparison already (partsAui).
		delete options.compare;
		for (const o of READ) delete options[o];
		// So does a mask (settledMasks).
		delete options.mask;
		const named = parsePattern(pattern) === undefined;
		for (const p of rootPattern(pattern, [], () => rows)) {
			const segments = parsePattern(p);
			// The table's own options, and those of one row, aren't a column's.
			if (!segments || segments.length < 2 || segments[0] !== '*') continue;
			const at: AuiFile = {};
			setOwn(
				at,
				pathPattern(segments.map((s) => (s === '*' ? EACH : s))),
				options
			);
			(named ? byName : byPath).push(at);
		}
	}
	return mergeAui([...byName, ...byPath]);
}

/**
 * Makes one set of options for the columns two compared tables share:
 *
 * - An option that says what a value means (MEANING) applies when both files say the same, or the other file
 *   has no value there. AGREED ones apply unless the files set them differently.
 * - Names of values (`values`) are taken one value at a time.
 * - Decimals are the most either file writes, so no digit is hidden.
 * - Any other, such as a heading, is the first file's that has one, an aui file's before what a file states.
 *
 * `settled` holds the options of the comparison itself, which win over these: no disagreement is told where it
 * sets the option. Each other disagreement is told to both files.
 */
export function sharedColumns(
	tables: readonly [ComparedTable, ComparedTable],
	settled: AuiOptions
): { file: AuiFile; problems: FileProblem[] } {
	const own = tables.map((f) => onColumns(f.own?.file ?? {}, f.rows));
	const stated = tables.map((f) => onColumns(f.stated, f.rows));
	/** Holds what each file says in all, its aui file over what it states. */
	const says = tables.map((_, i) => mergeAui([stated[i], own[i]]));
	const file: AuiFile = {};
	const problems: FileProblem[] = [];
	for (const pattern of new Set(says.flatMap((s) => Object.keys(s)))) {
		const segments = parsePattern(pattern)!;
		const at = <O extends OptionName>(from: AuiFile[], option: O) =>
			from.map((s) =>
				Object.hasOwn(s, pattern) ? s[pattern][option] : undefined
			);
		const first = (option: OptionName) =>
			[...at(own, option), ...at(stated, option)].find((v) => v !== undefined);
		const set = resolveOptions(
			settled,
			segments.map((s) => (s === '*' ? EACH : s))
		);
		const disagree = (option: string) => {
			for (const [i, f] of tables.entries())
				problems.push({
					name: f.own && Object.hasOwn(own[i], pattern) ? f.own.name : f.name,
					error: t('aui.errorFilesDisagree', { pattern, option })
				});
		};
		const out: Record<string, unknown> = {};
		const options = new Set(
			says.flatMap((s) =>
				Object.hasOwn(s, pattern)
					? (Object.keys(s[pattern]) as OptionName[])
					: []
			)
		);
		for (const option of options) {
			if (option === 'values') {
				const values = sharedNames(at(own, option), at(stated, option), (v) => {
					if (set?.values?.[v] === undefined)
						disagree(`values[${stringify(v)}]`);
				});
				if (Object.keys(values).length) out.values = values;
			} else if (option === 'decimals')
				out.decimals = Math.max(
					...at(says, option).filter((d) => d !== undefined)
				);
			else if (option === 'sourceDecimals')
				out.sourceDecimals = Math.max(
					...at(says, option).map((d, i) => {
						if (d !== undefined) return d;
						let most = 0;
						for (const v of valuesAt(tables[i].rows, segments))
							if (typeof v === 'number') most = Math.max(most, decimalsOf(v));
						return most;
					})
				);
			else {
				const [a, b] = at(says, option);
				const both = a !== undefined && b !== undefined;
				const other = tables[a === undefined ? 0 : 1];
				const apart = both
					? (MEANING.has(option) || AGREED.has(option))
						&& canonical(a) !== canonical(b)
					: MEANING.has(option) && !valuesAt(other.rows, segments).next().done;
				if (!apart) out[option] = first(option);
				else if (set?.[option as keyof typeof set] === undefined)
					disagree(option);
			}
		}
		if (Object.keys(out).length) setOwn(file, pattern, out);
	}
	return { file, problems };
}

type Names = NonNullable<Written['values']>;

/**
 * Merges the names two files give one column's values: an aui file's before what a file states. A value two of
 * the same kind name differently gets no name, and `apart` is told.
 */
function sharedNames(
	own: (Names | undefined)[],
	stated: (Names | undefined)[],
	apart: (value: string) => void
): Names {
	const out: Names = {};
	const all = [...own, ...stated].flatMap((n) => Object.keys(n ?? {}));
	for (const value of new Set(all)) {
		const given = [own, stated]
			.map((from) =>
				from.flatMap((n) => (n && Object.hasOwn(n, value) ? [n[value]] : []))
			)
			.find((names) => names.length)!;
		if (given.every((n) => canonical(n) === canonical(given[0])))
			setOwn(out, value, given[0]);
		else apart(value);
	}
	return out;
}
