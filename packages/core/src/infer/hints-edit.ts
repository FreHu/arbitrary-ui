import {
	applyEdits,
	modify,
	parse,
	type FormattingOptions,
	type ParseError
} from 'jsonc-parser';
import { isPlainObject } from './guards';
import type { Hint } from './hints';

/** One option of one hints key set to a value, or removed with `undefined`. */
export interface HintEdit {
	pattern: string;
	option: keyof Hint;
	value: unknown;
}

/** The file's own indentation, read from its first indented line; tabs for a new file. */
function formattingOf(text: string): FormattingOptions {
	const indent = /\n([ \t]+)\S/.exec(text)?.[1];
	if (!indent || indent.startsWith('\t'))
		return { insertSpaces: false, tabSize: 1, eol: '\n' };
	return { insertSpaces: true, tabSize: indent.length, eol: '\n' };
}

/**
 * The hints text with the edits made, the rest of it (comments, order, layout) as it was. A key
 * left with no options goes. Text that isn't a JSON object is left as it is, as nothing
 * could be written into it without losing it.
 */
export function editHints(text: string, edits: readonly HintEdit[]): string {
	let out = text.trim() ? text : '{}\n';
	const errors: ParseError[] = [];
	const root: unknown = parse(out, errors, { allowTrailingComma: true });
	if (errors.length || !isPlainObject(root)) return text;
	const formattingOptions = formattingOf(out);
	const write = (path: string[], value: unknown) =>
		(out = applyEdits(out, modify(out, path, value, { formattingOptions })));
	for (const e of edits) {
		write([e.pattern, e.option], e.value);
		const entry: unknown = parse(out, [], { allowTrailingComma: true })[
			e.pattern
		];
		if (isPlainObject(entry) && Object.keys(entry).length === 0)
			write([e.pattern], undefined);
	}
	return out;
}
