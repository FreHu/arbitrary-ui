// Builds the aui file's options: each one's reader, its JSON Schema rules and its TypeScript type from one definition.
import { isOneOf } from './guards';
import { columnKey, type ColumnKey } from './shape';

/** Holds a JSON Schema, or a part of one. */
export type JsonSchema = Record<string, unknown>;

/**
 * Holds why a value was refused, where the aui file's "unsupported value" error would say too little:
 * worded for the key it sits under (`"$.orders"`).
 */
export class Refusal {
	readonly messageFor: (pattern: string) => string;
	constructor(messageFor: (pattern: string) => string) {
		this.messageFor = messageFor;
	}
}

/**
 * Lists values written for an option, which the options spec runs through readAui and the editor's schema:
 * `valid` both take, `invalid` both refuse, and `readerOnly` the schema takes and readAui refuses, for a
 * check JSON Schema can't say (a time zone the browser knows, a JSONPath query that parses).
 */
export interface Examples {
	valid: unknown[];
	invalid: unknown[];
	readerOnly?: unknown[];
}

/** Defines one option of the aui file: how a written value is read, and what the editor checks it against. */
export interface Option<T> {
	/**
	 * Gives the JSON Schema rules a value must meet: types, fixed values, ranges, patterns. The words
	 * explaining them are aui-schema.ts's, so the readers don't carry them into every host.
	 */
	rules(): JsonSchema;
	/** Reads a written value: what the option holds, undefined for a value it doesn't take, or why not. */
	read(v: unknown): T | undefined | Refusal;
	/** Takes the option only on `$`, the whole document. */
	root?: true;
	/**
	 * Says the option holds formulas, which may give a file's path: an export carries a file one names. Any other text
	 * only mentions it (input/option-files.ts). Stated for every option that holds text of its own.
	 */
	formula: boolean;
	examples: Examples;
}

/** Defines an option of fixed values, which lists them, so the schema's words must explain each. */
export type ChoiceOption<V extends string> = Option<V> & {
	values: () => readonly V[];
};

/** Gives the type of what an option holds once read. */
export type OptionValue<O> = O extends Option<infer T> ? T : never;

/** Defines an option of any text. */
export const text = (o: { root?: true } = {}): Option<string> => ({
	formula: false,
	rules: () => ({ type: 'string' }),
	read: (v) => (typeof v === 'string' ? v : undefined),
	...(o.root && { root: true }),
	examples: { valid: ['Orders', ''], invalid: [5, null] }
});

/** Defines an option that names a table column by its key. */
export const column = (): Option<ColumnKey> => ({
	formula: false,
	rules: () => ({ type: 'string' }),
	read: (v) => (typeof v === 'string' ? columnKey(v) : undefined),
	examples: { valid: ['amount', 'customer.name'], invalid: [5, ['amount']] }
});

/** Defines an option that is true or false. */
export const flag = (): Option<boolean> => ({
	formula: false,
	rules: () => ({ type: 'boolean' }),
	read: (v) => (typeof v === 'boolean' ? v : undefined),
	examples: { valid: [true, false], invalid: ['true', 1] }
});

/** Defines an option of a whole number from `min` to `max`. */
export const whole = (min: number, max: number): Option<number> => ({
	formula: false,
	rules: () => ({ type: 'integer', minimum: min, maximum: max }),
	read: (v) =>
		typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
			? v
			: undefined,
	examples: {
		valid: [min, max],
		invalid: [min - 1, max + 1, min + 0.5, String(min)]
	}
});

/**
 * Defines an option of one of fixed values: a list, or a function where installed plugins add some.
 * The schema explains each value in aui-schema.ts's words.
 */
export function oneOf<V extends string>(
	values: readonly V[] | (() => readonly V[])
): ChoiceOption<V> {
	const list = typeof values === 'function' ? values : () => values;
	return {
		formula: false,
		rules: () => ({ enum: [...list()] }),
		read: (v) => (isOneOf(list(), v) ? v : undefined),
		values: list,
		examples: { valid: [...list()], invalid: ['not one of them', 5] }
	};
}

/**
 * Defines an option whose reader checks what the builders above can't: a shape of its own, or a meaning
 * (a query, a time zone). `o` says whether it holds formulas (Option.formula). Its examples must show both readAui and the schema agree, and what only readAui refuses.
 */
export const custom = <T>(
	read: (v: unknown) => T | undefined | Refusal,
	rules: () => JsonSchema,
	ex: Examples,
	o: { formula: boolean; root?: true }
): Option<T> => ({ rules, read, examples: ex, ...o });
