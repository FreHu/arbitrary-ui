// Lays out the JSON the scripts write into the repository (the examples, the Orca catalog), as read
// in the editor: tabs, and a list or object that fits its line on one. A file read object by object (a
// page's block, the catalog) spreads its objects, a property per line.

const WIDTH = 80;
/** Counts the columns one tab takes of a line. */
const TAB = 2;

/** Pairs each item of a list or object with what its line starts with: a property's key. */
const itemsOf = (value: object): [string, unknown][] =>
	Array.isArray(value)
		? value.map((x: unknown) => ['', x])
		: Object.entries(value).map(([k, x]) => [`${JSON.stringify(k)}: `, x]);

/** Tells whether a list holds only lists, or only objects, of several items each: it reads a row per line. */
const isRows = (value: unknown[]) =>
	value.length > 1
	&& value.every(
		(x) =>
			x !== null
			&& typeof x === 'object'
			&& Array.isArray(x) === Array.isArray(value[0])
			&& Object.keys(x).length > 1
	);

/** Writes a value on one line, or returns undefined when it holds rows or an object to spread. */
function oneLine(value: unknown, spread: boolean): string | undefined {
	if (value === null || typeof value !== 'object') return JSON.stringify(value);
	if (
		Array.isArray(value) ? isRows(value) : spread && Object.keys(value).length
	)
		return undefined;
	const parts: string[] = [];
	for (const [key, x] of itemsOf(value)) {
		const part = oneLine(x, spread);
		if (part === undefined) return undefined;
		parts.push(key + part);
	}
	if (Array.isArray(value)) return `[${parts.join(', ')}]`;
	return parts.length ? `{ ${parts.join(', ')} }` : '{}';
}

/** Joins numbers, as many to a line as fit `width`. */
function filled(numbers: string[], width: number, newline: string): string {
	const lines = [numbers[0]];
	for (const [i, n] of numbers.entries()) {
		if (!i) continue;
		const comma = i < numbers.length - 1 ? 1 : 0;
		const line = `${lines.at(-1)}, ${n}`;
		if (line.length + comma <= width) lines[lines.length - 1] = line;
		else lines.push(n);
	}
	return lines.join(`,${newline}`);
}

/** Writes a value at `depth`, where `used` columns of its line go to a key before it and a comma after. */
function layOut(
	value: unknown,
	spread: boolean,
	depth: number,
	used: number
): string {
	const line = oneLine(value, spread);
	if (value === null || typeof value !== 'object') return line!;
	const items = itemsOf(value);
	const room = WIDTH - depth * TAB - used;
	if (line !== undefined && (!items.length || line.length <= room)) return line;
	const newline = `\n${'\t'.repeat(depth + 1)}`;
	const texts = items.map(
		([key, x], i) =>
			key
			+ layOut(
				x,
				spread,
				depth + 1,
				key.length + (i < items.length - 1 ? 1 : 0)
			)
	);
	const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
	const body =
		Array.isArray(value) && value.every((x) => typeof x === 'number')
			? filled(texts, WIDTH - (depth + 1) * TAB, newline)
			: texts.join(`,${newline}`);
	return `${open}${newline}${body}\n${'\t'.repeat(depth)}${close}`;
}

/**
 * Writes what JSON.stringify takes, laid out to be read, without a newline at the end. `spread`
 * writes every object a property per line.
 */
export const layOutJson = (value: unknown, spread = false): string =>
	layOut(JSON.parse(JSON.stringify(value)), spread, 0, 0);
