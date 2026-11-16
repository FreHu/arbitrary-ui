/**
 * A Mermaid diagram's lines after its header, trimmed, blank lines and `%%` comments left out,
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
