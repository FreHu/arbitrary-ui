// Reads TOML (Cargo.toml, pyproject.toml, Hugo's and Netlify's settings) with smol-toml, and finds where
// a value sits in its text, line by line, as a cursor in the text or an Alt+click on a value asks.
import { stringify } from '../json';
import { parse, TomlDate, TomlError } from 'smol-toml';
import { EVERY, everyPattern, type AuiOptions, type Path } from '../aui';
import type { TextRange } from '../locate';
import { memoLong } from '../memo';
import { ownOrMade, setOwn } from '../record';
import { keepsSpellings, rememberSpelling } from '../values/written-digits';

/**
 * Reads a TOML text: its tables as objects, an integer past 2^53 as a BigInt (exact, as JSON's are), and
 * a date or a time as the text it is written as (`1979-05-27T07:32:00-08:00`, `07:32:00`), which the
 * viewer reads as it would anywhere. Throws TOML's own error, which names the line and column.
 */
export function readToml(text: string): Record<string, unknown> {
	try {
		const read = (t: string) =>
			parse(t, { integersAsBigInt: 'asNeeded', maxDepth: 500 });
		return written(
			read(text),
			keepsSpellings() ? read(markedNumbers(text)) : undefined
		) as Record<string, unknown>;
	} catch (e) {
		if (!(e instanceof TomlError)) throw e;
		// Its message carries the line drawn with a caret under it; the editor shows the place itself.
		const what = e.message
			.split('\n')[0]
			.replace(/^Invalid TOML document: /, '');
		throw new Error(
			`${what.charAt(0).toUpperCase()}${what.slice(1)} at line ${e.line}, column ${e.column}`,
			{ cause: e }
		);
	}
}

/** Matches a TOML table's header line: `[lints]`, `[[bin]]`, `[tool.ruff]`, `["a b"]`. */
const TABLE_HEADER =
	/^[ \t]*\[{1,2}[ \t]*[\w"'.-][\w"'. -]*\]{1,2}[ \t]*(?:#.*)?$/m;
/** Matches a key whose value opens on its line and goes on below: a list, an inline table, a long string. */
const OPENS_BELOW =
	/^[ \t]*[\w"'.-]+[ \t]*=[ \t]*(?:\[|\{|"""|''')[ \t]*(?:#.*)?$/m;
/** Matches a key assigned the way TOML writes it, with spaces around the `=`. */
const SPACED_KEY = /^[ \t]*[\w"'.-]+ = \S/m;

/**
 * Tells whether text with no name to say so is TOML: it parses as TOML to keys, and has what only
 * TOML among such texts has, a table's header or a value that runs over lines. `a = 1` alone is
 * valid TOML too, but as likely a line of prose, an .env file or code: that stays text. INI with
 * bare values, .env, properties and logfmt don't parse; one that does means the same data.
 */
export function looksToml(text: string): boolean {
	if (!SPACED_KEY.test(text)) return false;
	if (!TABLE_HEADER.test(text) && !OPENS_BELOW.test(text)) return false;
	try {
		return Object.keys(readToml(text)).length > 0;
	} catch {
		return false;
	}
}

/**
 * Turns TOML's dates back into their text, everywhere in the value. TOML writes the milliseconds a time
 * has; one written without them (`07:32:00`) comes back without them too. `marked`, the same value read
 * from markedNumbers, says how each number is spelled.
 */
function written(v: unknown, marked?: unknown): unknown {
	if (v instanceof TomlDate)
		return v.toISOString().replace(/\.000(?=Z|[+-]\d\d:\d\d|$)/, '');
	if (!v || typeof v !== 'object') return v;
	const at = (k: string | number) =>
		(marked as Record<string | number, unknown> | undefined)?.[k];
	const spell = (out: object, k: string | number, x: unknown) => {
		const m = at(k);
		if (typeof m === 'string' && m.startsWith(MARK) && typeof x !== 'string')
			rememberSpelling(out, k, m.slice(MARK.length), x);
	};
	if (Array.isArray(v)) {
		const out = v.map((x, i) => written(x, at(i)));
		v.forEach((x, i) => spell(out, i, x));
		return out;
	}
	const out: Record<string, unknown> = {};
	for (const [k, x] of Object.entries(v)) {
		setOwn(out, k, written(x, at(k)));
		spell(out, k, x);
	}
	return out;
}

/** Starts the text markedNumbers puts in a number's place: a control character no TOML text may hold. */
const MARK = '\u0001';
/** Matches a number where a value starts; a date (`1979-05-27`) and a time go on past it. */
const NUMBER =
	/[+-]?(?:0x[\da-f_]+|0o[0-7_]+|0b[01_]+|inf|nan|\d[\d_]*(?:\.[\d_]+)?(?:e[+-]?[\d_]+)?)(?=[\s,\]}#]|$)/iy;
const QUOTED =
	/"""[\s\S]*?(?:"""+|$)|'''[\s\S]*?(?:'''+|$)|"(?:\\.|[^"\\\n])*"|'[^'\n]*'/y;

/**
 * Rewrites a TOML text with every number as a string of its spelling, marked: the parser says nothing of
 * how a number is written, and read again this way it does.
 */
function markedNumbers(text: string): string {
	let out = '';
	/** Holds the lists and inline tables open around the place read. */
	const open: string[] = [];
	/** Tells a value from a key or a table's header, where digits are a name. */
	let inValue = false;
	const take = (re: RegExp, at: number) => {
		re.lastIndex = at;
		return re.exec(text)?.[0];
	};
	for (let i = 0; i < text.length;) {
		const c = text[i];
		let token = c;
		if (c === '"' || c === "'") token = take(QUOTED, i) ?? c;
		else if (c === '#') token = text.slice(i, lineEnd(text, i));
		else if (!inValue) {
			if (c === '=') inValue = true;
			else if (c === '}' && open.at(-1) === '{') {
				open.pop();
				inValue = true;
			}
		} else if (c === '[' || c === '{') {
			open.push(c);
			inValue = c === '[';
		} else if (c === ']' || c === '}') open.pop();
		else if (c === ',') inValue = open.at(-1) !== '{';
		else if (c === '\n') inValue = open.length > 0;
		else if (/[\s=[,]/.test(text[i - 1])) {
			const number = take(NUMBER, i);
			if (number) {
				out += `"\\u0001${number}"`;
				i += number.length;
				continue;
			}
		}
		out += token;
		i += token.length;
	}
	return out;
}

/** Finds the end of the line `at` is on. */
function lineEnd(text: string, at: number) {
	const end = text.indexOf('\n', at);
	return end < 0 ? text.length : end;
}

/** Holds a key's line or a table's header: the value's path, and where it is written, key to value's end. */
interface Entry {
	path: Path;
	range: TextRange;
	/** Marks an array of tables' header, `[[sites]]`: its path names one item of the list. */
	item?: true;
	/** Holds the comment that describes it: the lines right above it, and one after its value. */
	comment?: string;
}

/**
 * Lists where each key and each table header sits, in text order, with the comment that describes
 * it. Each line is read as TOML writes it: `[table]`, `[[array of tables]]` (each one an item of its
 * list), `dotted.key = value`; a value over several lines (a `"""` string, an array) ends where it
 * closes. A comment describes the key or header right under it, a blank line between them sets it
 * apart; one after a value on its line describes that key.
 */
const entries = memoLong((text: string): Entry[] => {
	const out: Entry[] = [];
	/** Counts each array of tables' items so far, by its path with the indexes above it. */
	const items = new Map<string, number>();
	let table: Path = [];
	let offset = 0;
	let above: string[] = [];
	const lines = text.split('\n');
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].replace(/\r$/, '');
		const start = offset;
		offset += lines[i].length + 1;
		const trimmed = line.trim();
		if (trimmed.startsWith('#')) {
			above.push(trimmed.slice(1).trim());
			continue;
		}
		const comment = above.join('\n') || undefined;
		above = [];
		const lead = line.length - line.trimStart().length;
		const at = start + lead;
		const header = /^\[(\[?)\s*/.exec(line.trimStart());
		if (header) {
			const key = readKey(line, lead + header[0].length);
			if (!key) continue;
			const path = resolve(key.segments, items, !!header[1]);
			if (header[1]) {
				const id = stringify(path);
				const n = items.get(id) ?? -1;
				items.set(id, n + 1);
				path.push(n + 1);
			}
			table = path;
			const after = commentIn(line, key.end);
			out.push({
				path,
				range: { start: at, end: start + after.end },
				...(header[1] && { item: true as const }),
				...described(comment, after.text)
			});
			continue;
		}
		const key = readKey(line, lead);
		if (!key || line[key.end] !== '=') continue;
		// The value may run on over lines: a multi-line string, an array, an inline table.
		let open = openAfter(line.slice(key.end + 1));
		const after = open
			? { end: line.trimEnd().length }
			: commentIn(line, key.end + 1);
		let end = start + after.end;
		while (open && i + 1 < lines.length) {
			const next = lines[++i];
			end = offset + next.trimEnd().length;
			offset += next.length + 1;
			open = stillOpen(open, next);
		}
		out.push({
			path: [...table, ...key.segments],
			range: { start: at, end },
			...described(comment, after.text)
		});
	}
	return out;
});

/** Joins the comment above an entry and the one after it on its line; none when both are empty. */
const described = (above: string | undefined, after: string | undefined) => {
	const comment = [above, after].filter(Boolean).join('\n');
	return comment ? { comment } : {};
};

/**
 * Finds where a line's value ends and the comment after it starts, from `from` on, its strings
 * skipped: `name = "a # b" # the name` ends at the closing quote, its comment `the name`.
 */
function commentIn(line: string, from: number): { end: number; text?: string } {
	const i = codeEnd(line, from);
	if (i === line.length) return { end: line.trimEnd().length };
	return {
		end: line.slice(0, i).trimEnd().length,
		text: line.slice(i + 1).trim() || undefined
	};
}

/**
 * Finds where a line's comment starts, from `from` on, its strings skipped: the `#` outside quotes, else
 * the line's length. `visit` sees each character outside strings on the way.
 */
function codeEnd(s: string, from: number, visit?: (c: string) => void): number {
	let quote: string | undefined;
	for (let i = from; i < s.length; i++) {
		const c = s[i];
		if (quote) {
			if (c === '\\' && quote === '"') i++;
			else if (c === quote) quote = undefined;
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '#') return i;
		else visit?.(c);
	}
	return s.length;
}

/**
 * Reads a TOML file's comments as descriptions of what they describe, as a YAML file's are: a comment
 * above a key or a table, or after a value on its line, describes that key. Keyed by path, as
 * options. A key inside an array of tables describes that field in every item
 * (`$.tool.sites[*].zones`), so a table's column heading shows it; one above `[[sites]]` the list.
 */
export function tomlComments(text: string): AuiOptions {
	const out: AuiOptions = {};
	for (const e of entries(text)) {
		if (!e.comment) continue;
		const path = e.item ? e.path.slice(0, -1) : e.path;
		const pattern = everyPattern(
			path.map((s) => (typeof s === 'number' ? EVERY : s))
		);
		// The first item's comment describes the list; a later item's says the same again or less.
		ownOrMade(out, pattern, () => ({ description: e.comment }));
	}
	return out;
}

/** Holds what a value left open at its line's end: a multi-line string's quotes, or brackets deep. */
type Open = { quotes: string } | { depth: number } | undefined;

/** Reads what a value leaves open at its line's end, its strings skipped. */
function openAfter(value: string): Open {
	const quotes = /("""|''')/.exec(value);
	if (quotes) {
		const rest = value.slice(quotes.index + 3);
		return rest.includes(quotes[1]) ? undefined : { quotes: quotes[1] };
	}
	const depth = bracketDepth(value, 0);
	return depth > 0 ? { depth } : undefined;
}

/** Reads whether a line closes what was left open, or leaves it open still. */
function stillOpen(open: NonNullable<Open>, line: string): Open {
	if ('quotes' in open) return line.includes(open.quotes) ? undefined : open;
	const depth = bracketDepth(line, open.depth);
	return depth > 0 ? { depth } : undefined;
}

/** Counts brackets and braces opened less closed, from `depth`, outside strings and comments. */
function bracketDepth(s: string, depth: number): number {
	codeEnd(s, 0, (c) => {
		if (c === '[' || c === '{') depth++;
		else if (c === ']' || c === '}') depth--;
	});
	return depth;
}

/**
 * Reads a key from `from` on: bare (`name`), quoted (`"a b"`, `'c'`) or dotted (`tool.poetry`), up to
 * the `=` after it or a header's closing bracket. Undefined on a line that holds no key there.
 */
function readKey(
	line: string,
	from: number
): { segments: string[]; end: number } | undefined {
	const segments: string[] = [];
	let i = from;
	for (;;) {
		while (line[i] === ' ' || line[i] === '\t') i++;
		const c = line[i];
		if (c === '"' || c === "'") {
			let j = i + 1;
			let value = '';
			while (j < line.length && line[j] !== c) {
				if (c === '"' && line[j] === '\\') {
					value += unescape(line[j + 1]);
					j += 2;
				} else value += line[j++];
			}
			if (j >= line.length) return undefined;
			segments.push(value);
			i = j + 1;
		} else {
			const bare = /^[A-Za-z0-9_-]+/.exec(line.slice(i));
			if (!bare) return undefined;
			segments.push(bare[0]);
			i += bare[0].length;
		}
		while (line[i] === ' ' || line[i] === '\t') i++;
		if (line[i] !== '.') return { segments, end: i };
		i++;
	}
}

/** Holds what a quoted key's escapes stand for; any other escaped character is itself. */
const ESCAPES: Record<string, string> = { n: '\n', t: '\t' };
const unescape = (c: string | undefined) => (c && ESCAPES[c]) ?? c ?? '';

/**
 * Turns a header's keys into a path: through an array of tables, its latest item (`[[a]]` then
 * `[a.b]`). An array of tables' own header (`list`) leaves its last key bare: it gets its next item.
 */
function resolve(
	segments: string[],
	items: Map<string, number>,
	list: boolean
): (string | number)[] {
	const path: (string | number)[] = [];
	segments.forEach((s, i) => {
		path.push(s);
		const n = items.get(stringify(path));
		if (n !== undefined && !(list && i === segments.length - 1)) path.push(n);
	});
	return path;
}

/** Tells whether `prefix` starts `path`, segment by segment, numbers and their text alike. */
const startsWith = (path: Path, prefix: Path) =>
	prefix.length <= path.length
	&& prefix.every((s, i) => String(s) === String(path[i]));

/**
 * Finds where a value sits in a TOML text: its key's line through its value's end, or its table's
 * header. A path the text has only part of (an item of an inline array) lands on the deepest part
 * it has.
 */
export function locateToml(text: string, path: Path): TextRange | undefined {
	let best: Entry | undefined;
	for (const e of entries(text))
		if (
			startsWith(path, e.path)
			&& (!best || e.path.length >= best.path.length)
		)
			best = e;
	return best?.range;
}

/** Finds the path of the key or header at `offset`; between them, the table it sits in. */
export function tomlPathAt(text: string, offset: number): Path {
	let table: Path = [];
	for (const e of entries(text)) {
		if (e.range.start > offset) break;
		if (offset <= e.range.end) return e.path;
		if (text[e.range.start] === '[') table = e.path;
	}
	return table;
}
