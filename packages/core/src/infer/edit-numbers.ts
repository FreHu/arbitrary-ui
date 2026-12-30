// Changes a list of numbers of a JSON text as one value (`[1, 2, 3]`): numbers changed, added, taken out or moved in
// one go. The numbers that stay keep what the file writes around them: its spaces, line breaks and comments.
import type { Path } from './aui';
import { spliced, type TextEdit } from './edit';
import { isNumeric } from './guards';
import { numbersWritten } from './json-layout';
import { jsonNodeAt, type TextFormat } from './locate';
import { fenceCode } from './markdown';

/** Tells whether a value is a list of numbers alone, which is changed whole. */
export const isNumberList = (v: unknown): v is (number | bigint)[] =>
	Array.isArray(v) && v.length > 0 && v.every(isNumeric);

/** Matches a number as JSON writes one. */
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/;

/**
 * Reads what was typed for a list of numbers, with a comma between them, in the list's brackets or without:
 * each as typed. `empty` where nothing was typed, `other` where something isn't a number.
 */
export function numbersTyped(typed: string): string[] | 'empty' | 'other' {
	const inner = /^\s*\[([^]*)\]\s*$/.exec(typed)?.[1] ?? typed;
	if (!inner.trim()) return 'empty';
	const numbers = inner.split(',').map((n) => n.trim());
	return numbers.every((n) => NUMBER.test(n)) ? numbers : 'other';
}

/** Finds the JSON that holds the list at `path`, in a file, a record of JSON lines or a markdown file's block, and its place there. */
function jsonAround(text: string, path: Path, format: TextFormat) {
	if (format === 'json') return { start: 0, end: text.length, at: path };
	if (format === 'ndjson') {
		const record = jsonNodeAt(text, path.slice(0, 1), format);
		return (
			record && {
				start: record.offset,
				end: record.offset + record.length,
				at: path.slice(1)
			}
		);
	}
	if (format !== 'markdown' || path[0] !== 'blocks' || path[2] !== 'value')
		return undefined;
	const fence = fenceCode(text, Number(path[1]));
	return fence?.format === 'json'
		? { ...fence.code, at: path.slice(3) }
		: undefined;
}

/** Lists the numbers of the list at `path` as the JSON `code` writes them; undefined where that is no list of numbers. */
function numbersIn(code: string, path: Path): string[] | undefined {
	const node = jsonNodeAt(code, path);
	const items = node?.type === 'array' ? (node.children ?? []) : [];
	return items.length && items.every((n) => n.type === 'number')
		? items.map((n) => code.slice(n.offset, n.offset + n.length))
		: undefined;
}

/** Gives the list of numbers at `path` as a field holds it: `1, 2.50, 3`. Undefined where the text writes none there. */
export function writtenNumbers(
	text: string,
	path: Path,
	format: TextFormat
): string | undefined {
	const json = jsonAround(text, path, format);
	return (
		json && numbersIn(text.slice(json.start, json.end), json.at)?.join(', ')
	);
}

/** Writes `numbers` as the list of numbers at `path`. Refused where the text writes none there. */
export function editNumbers(
	text: string,
	path: Path,
	numbers: string[],
	format: TextFormat
): TextEdit {
	const json = jsonAround(text, path, format);
	const code = json && text.slice(json.start, json.end);
	if (!json || !code || !numbersIn(code, json.at)) return { refused: 'place' };
	const next = numbersWritten(code, json.at, numbers);
	if (numbersIn(next, json.at)?.join() !== numbers.join())
		return { refused: 'broke' };
	// The list whole: a field opened on it finds it again there.
	const was = jsonNodeAt(code, json.at)!;
	const now = jsonNodeAt(next, json.at)!;
	return spliced(
		text,
		{
			start: json.start + was.offset,
			end: json.start + was.offset + was.length
		},
		next.slice(now.offset, now.offset + now.length)
	);
}
