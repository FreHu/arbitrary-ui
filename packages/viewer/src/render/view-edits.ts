/*
 * Turns one choice of the reader's into edits to the aui file, the way Save view writes them (see
 * ViewChoices, which holds the choices).
 */
import {
	EACH,
	matchingKeys,
	pathPattern,
	type FieldOptions,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { stringify } from '@arbitrary-ui/core/infer/json';

/**
 * Turns a path into an option's pattern, a row's index as every row's (`*`): `$.orders[*].lines`. A markdown
 * file's block keeps its place (`$.blocks[3].value`): the blocks are the file's parts, not rows of one table.
 */
export const everyRowPattern = (path: Path) => pathPattern(everyRowPath(path));

/** Turns a path's list positions into every item's, as everyRowPattern writes them. */
export const everyRowPath = (path: Path): Path =>
	path.map((p, i) =>
		typeof p === 'number' && !(i === 1 && isBlockPath(path)) ? EACH : p
	);

/** Tells whether a path is in a markdown file's table or data block: `['blocks', 3, 'value', …]`. */
export const isBlockPath = (path: Path) =>
	path[0] === 'blocks'
	&& typeof path[1] === 'number'
	&& (path[2] === 'value' || path[2] === 'rows');

/**
 * Compares one option as the reader set it (`undefined` untouched, `null` turned off) against the
 * options': setting it writes it on this exact path, which outranks the file's other keys;
 * turning it off takes it off every key that gives it here.
 */
export function auiEdit(
	auiOptions: AuiOptions,
	at: Path,
	option: keyof FieldOptions,
	mine: unknown,
	fromOptions: unknown
): AuiEdit[] {
	if (mine === undefined) return [];
	const value = mine ?? undefined;
	if (stringify(value) === stringify(fromOptions)) return [];
	// A row's index as every row's (`[]`): the tables opened in a list's rows share one layout.
	if (value !== undefined)
		return [
			{
				pattern: everyRowPattern(at),
				option,
				value
			}
		];
	return matchingKeys(auiOptions, at)
		.filter(({ placed }) => auiOptions[placed]?.[option] !== undefined)
		.map(({ placed }) => ({
			pattern: placed,
			option,
			value: undefined
		}));
}
