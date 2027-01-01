// Runs formulas where a script reads the answer: once over the whole document (`expr --root`), or for
// every item of one table (`expr --values`). A mistake in the formula, or a field that isn't there,
// throws: nothing on stdout looks like an answer that isn't one.
import {
	closestName,
	unknownNameText,
	type UnknownName
} from '@arbitrary-ui/core/infer/closest-name';
import type { FormulaError } from '@arbitrary-ui/core/infer/formula/compile';
import { unknownFields } from '@arbitrary-ui/core/infer/formula/fields-read';
import {
	workOut,
	type FormulaProblem
} from '@arbitrary-ui/core/infer/formula/table';
import { FormulaFault } from '@arbitrary-ui/core/infer/formula/values';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { errorText, faultText } from '@arbitrary-ui/core/infer/formula/words';
import { tablePaths, type TableTrial } from '@arbitrary-ui/viewer/report';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { hasEmptyList } from './formula-flags';

/** Says what is wrong with a formula, and marks the place: `expr: No function "sumn". (unknown_function)`. */
export function mistakeText(
	what: string,
	formula: string,
	error: FormulaError | NonNullable<FormulaProblem['error']>,
	name = ''
): string {
	const said = `${what}: ${errorText(error, name)} (${error.code})`;
	if (error.end === 0) return said;
	const caret = `${' '.repeat(error.start)}${'^'.repeat(Math.max(1, error.end - error.start))}`;
	return `${said}\n  ${formula}\n  ${caret}`;
}

/** Says a formula reads fields that aren't there, each with the closest one: `no column "amuont" at $ (…)`. */
export const unknownText = (
	what: string,
	kind: 'column' | 'field',
	unknown: readonly UnknownName[],
	at: string
) =>
	`${what}: no ${kind}${unknown.length > 1 ? 's' : ''} ${unknown.map(unknownNameText).join(', ')} at ${at}.`;

/**
 * Compiles and runs `formula` once against `value` (`@` is the root value; top-level keys of an
 * object are also in scope). Throws on a mistake, a name the document has no field of, and a formula
 * that fails.
 */
export function evalRootFormula(
	formula: string,
	value: unknown,
	timeZone?: string,
	/** Told where the answer depends on the time zone. */
	onzone?: () => void
): unknown {
	const compiled = workOut(formula, value, { timeZone, onzone });
	if ('error' in compiled)
		throw new Error(mistakeText('expr', formula, compiled.error));
	const isList = Array.isArray(value);
	const fields =
		typeof value === 'object' && value !== null && !isList
			? Object.keys(value)
			: [];
	const unknown = unknownFields(formula, [value], new Set(fields));
	if (unknown.length)
		throw new Error(
			unknownText('expr', 'field', unknown, '$')
				+ (isList && !unknown[0].name.startsWith('@')
					? ` The data is a list: read its items through @, as in @[].${unknown[0].name}.`
					: '')
		);
	try {
		return compiled.value();
	} catch (e) {
		if (e instanceof FormulaFault)
			throw new Error(`expr: ${faultText(e)} (${e.code})\n  ${formula}`, {
				cause: e
			});
		throw e;
	}
}

/** Says which time zone the values a formula gives go by, as days taken from moments do. */
export const zoneText = (what: string, timeZone?: string) =>
	`${what} in the time zone ${timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone}.`;

export interface FormulaValues {
	/** Holds one value per item, in order, `null` where the formula failed. */
	values: unknown[];
	warnings: string[];
}

/**
 * Takes the values of a formula tried on one table (`formulaTrialOf` with `every`). Throws on a mistake, a
 * field no item has, and where the data has several tables and none was named, or none at all.
 */
export function formulaValues(
	trials: readonly TableTrial[],
	formula: string,
	o: TableSource & {
		/** Holds the table --table names. */
		table?: string;
	}
): FormulaValues {
	if (!trials.length) {
		// No items today, so no values.
		if (hasEmptyList(o.value, o.table)) return { values: [], warnings: [] };
		throw new Error(noTableText('expr', o.table, o));
	}
	const paths = [...new Set(trials.map((t) => t.path))];
	if (paths.length > 1)
		throw new Error(
			`expr: the data has several tables (${paths.join(', ')}). Pick one with --table.`
		);
	const [{ path, error }] = trials;
	if (error) throw new Error(mistakeText('expr', formula, error));
	// A field only some orders' lines have is known.
	const unknown = (trials[0].unknown ?? []).filter((u) =>
		trials.every((t) => t.unknown?.some((x) => x.name === u.name))
	);
	if (unknown.length)
		throw new Error(unknownText('expr', 'column', unknown, path));
	const values = trials.flatMap((t) => t.values.map((v) => v.value));
	const failed = trials.reduce((n, t) => n + t.failed, 0);
	const first = trials.find((t) => t.failures.length)?.failures[0];
	// A list of bare values has no place to say what they count in.
	const unit = trials.find((t) => t.unit !== undefined)?.unit;
	const scaled = trials.find((t) => t.multiplier !== undefined)?.multiplier;
	const zone = trials.find((t) => t.timeZone !== undefined)?.timeZone;
	return {
		values,
		warnings: [
			...(unit === undefined ? [] : [`${path}: the values are in ${unit}.`]),
			...(scaled === undefined
				? []
				: [
						`${path}: the values are as written; "multiplier": ${stringify(scaled)} shows them scaled.`
					]),
			...(zone === undefined
				? []
				: [zoneText(`${path}: the values take days`, zone)]),
			...(first
				? [
						failedText(
							'the formula',
							path,
							failed,
							values.length,
							new FormulaFault(first.code as FormulaFault['code'], first.detail)
						)
					]
				: []),
			...new Set(
				trials.flatMap((t) => (t.warnings ?? []).map((w) => `${path}: ${w}`))
			)
		]
	};
}

/** Says for how many items a formula failed, and why for the first: their value is `null`. */
export const failedText = (
	what: string,
	at: string,
	failed: number,
	items: number,
	fault: FormulaFault
) =>
	`${at}: ${what} gives null for ${failed} of ${items} items. The first: ${faultText(fault)}`;

/** Holds the data a formula was tried on, with the options that say what its tables are. */
export interface TableSource {
	value: unknown;
	auiOptions: AuiOptions;
	schemaOptions?: AuiOptions;
}

/** Says there is no table to work a formula out for: at the place named, or in the data at all. */
export function noTableText(
	what: string,
	table: string | undefined,
	{ value, auiOptions, schemaOptions }: TableSource
): string {
	if (table === undefined)
		return `${what}: the data holds no table.${what === 'expr' ? ' Work the formula out once for the whole document with --root.' : ''}`;
	const tables = tablePaths(value, auiOptions, schemaOptions)
		.map((t) => t.path)
		.slice(0, 10);
	const close = closestName(table, tables);
	return `--table: no table at ${table}${close ? ` (did you mean ${close}?)` : ''}. ${tables.length ? `Tables in the data: ${tables.join(', ')}.` : 'The data has none.'}`;
}
