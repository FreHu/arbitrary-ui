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

/** Resolves Mermaid's character codes: `#59;` by number, `#quot;` by name. */
export const decodeCodes = (s: string) =>
	s
		.replace(/#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
		.replace(/#(\w+);/g, (m, n: string) => NAMED_CODES[n] ?? m);
