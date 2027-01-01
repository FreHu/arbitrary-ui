import { own } from '@arbitrary-ui/core/infer/record';

/**
 * Returns a Mermaid diagram's lines after its header, trimmed, blank lines and `%%` comments left out,
 * with what `header` matched in the first; or undefined when it doesn't match.
 */
export function sourceLines(
	source: string,
	header: RegExp
): { head: RegExpExecArray; lines: string[] } | undefined {
	const lines = source
		.replace(/\r\n?/g, '\n')
		.split('\n')
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith('%%'));
	const head = header.exec(lines.shift() ?? '');
	return head ? { head, lines } : undefined;
}

/** Describes a diagram for screen readers, as Mermaid's `accTitle` and `accDescr` write it. */
export interface Described {
	title?: string;
	description?: string;
}

/**
 * Takes Mermaid's lines for screen readers out of a diagram's text: `accTitle: …`, `accDescr: …`, and
 * `accDescr { … }` over several lines, in any kind of diagram. Returns the text without them, and
 * what they said.
 */
export function takeDescribed(text: string): {
	text: string;
	described: Described;
} {
	const described: Described = {};
	const kept: string[] = [];
	let block: string[] | undefined;
	for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
		const l = line.trim();
		let m: RegExpExecArray | null;
		if (block) {
			const end = l.indexOf('}');
			block.push(end < 0 ? l : l.slice(0, end));
			if (end >= 0) {
				described.description = block.filter(Boolean).join(' ').trim();
				block = undefined;
			}
		} else if ((m = /^accTitle\s*:\s*(.*)$/.exec(l)))
			described.title = m[1].trim();
		else if ((m = /^accDescr\s*:\s*(.*)$/.exec(l)))
			described.description = m[1].trim();
		else if ((m = /^accDescr\s*\{(.*)$/.exec(l))) {
			const end = m[1].indexOf('}');
			if (end >= 0) described.description = m[1].slice(0, end).trim();
			else block = [m[1].trim()];
		} else kept.push(line);
	}
	return { text: kept.join('\n'), described };
}

/** Splits a line into statements: split at `;` outside quotes and brackets, trimmed, empty ones left out. */
export function statementsOf(line: string): string[] {
	const out: string[] = [];
	let quoted = false;
	let depth = 0;
	let from = 0;
	for (let i = 0; i < line.length; i++) {
		const c = line[i];
		if (c === '"') quoted = !quoted;
		else if (quoted) continue;
		else if ('[({'.includes(c)) depth++;
		else if (')]}'.includes(c)) depth = Math.max(0, depth - 1);
		else if (c === ';' && depth === 0) {
			out.push(line.slice(from, i).trim());
			from = i + 1;
		}
	}
	out.push(line.slice(from).trim());
	return out.filter(Boolean);
}

/** Turns `<br>` into a line break. */
export const lineBreaks = (s: string) => s.replace(/<br\s*\/?>/gi, '\n');

/**
 * Maps Mermaid's names for what its syntax would read (`#quot;`). Its documentation takes any HTML
 * character name; these are the ones read here.
 */
const NAMED_CODES: Record<string, string> = {
	quot: '"',
	amp: '&',
	lt: '<',
	gt: '>',
	nbsp: ' ',
	semi: ';'
};

/**
 * Resolves character codes: Mermaid's (`#59;` by number, `#quot;` by name) and HTML's (`&#59;`,
 * `&#x3B;`, `&amp;`), which Mermaid shows resolved too, as it draws labels as HTML.
 */
export const decodeCodes = (s: string) =>
	s
		.replace(/&#x([\da-f]+);/gi, (_, n: string) =>
			String.fromCodePoint(parseInt(n, 16))
		)
		.replace(/[&]?#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
		.replace(/[&#](\w+);/g, (m, n: string) => own(NAMED_CODES, n) ?? m);

/** Names what Mermaid reads differently between diagram types in a label. */
export interface MermaidTextOptions {
	/** Takes off a label's quotes. Off where the quotes are text, as in a sequence diagram's messages. */
	quotes?: boolean;
	/** Leaves out HTML tags (flowchart labels hold `<b>`, `<i>`). */
	tags?: boolean;
	/** Leaves out Font Awesome icons (`fa:fa-user`). */
	icons?: boolean;
	/** Reads a written `\n` as a line break (state descriptions). */
	escapedNewlines?: boolean;
	/** Puts the words of an unquoted label one space apart. */
	collapseSpaces?: boolean;
}

/**
 * Turns a label as Mermaid's source writes it into text to show: quotes off, a markdown string
 * (a backtick-quoted `**bold**`) shown plain, `<br>` a line break, character codes (`#59;`) resolved.
 */
export function mermaidText(
	raw: string,
	{
		quotes = true,
		tags = false,
		icons = false,
		escapedNewlines = false,
		collapseSpaces = false
	}: MermaidTextOptions = {}
): string {
	let s = raw.trim();
	let quoted = false;
	if (quotes && s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
		s = s.slice(1, -1);
		quoted = true;
	}
	if (quotes && s.length >= 2 && s.startsWith('`') && s.endsWith('`'))
		s = s.slice(1, -1).replace(/\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_/g, '$1$2$3');
	else if (collapseSpaces && !quoted) s = s.replace(/\s+/g, ' ');
	if (escapedNewlines) s = s.replace(/\\n/gi, '\n');
	s = lineBreaks(s);
	if (tags) s = s.replace(/<[^>]+>/g, '');
	s = decodeCodes(s);
	if (icons) s = s.replace(/\bfa[bsr]?:fa-[\w-]+\s*/g, '');
	return s.trim();
}

/** Returns what follows `title` on a line, as written, or undefined when the line isn't a title. */
export const titleOf = (line: string) => /^title\s+(.*)$/.exec(line)?.[1];
