/**
 * A Mermaid diagram's lines after its header, trimmed, blank lines and `%%` comments left out; or
 * undefined when its first line isn't `header`.
 */
export function sourceLines(
	source: string,
	header: RegExp
): string[] | undefined {
	const lines = source
		.replace(/\r\n?/g, '\n')
		.split('\n')
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith('%%'));
	return header.test(lines.shift() ?? '') ? lines : undefined;
}
