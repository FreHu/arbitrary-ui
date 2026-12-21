/**
 * Removes the indentation every changed or context line of a unified diff shares after its marker
 * (`+`, `-`, space), keeping the marker column: a diff pasted from inside a function reads flush.
 *
 * - Header lines (`@@`, `diff --git`, `index`, `\ No newline…`, and `---`/`+++` before a hunk's lines)
 *   stay as they are and don't count.
 * - Only a prefix written the same on every line goes, so tabs and spaces are never traded.
 * - Lines blank after their marker don't count; they lose what they have of the prefix.
 * - Text with a non-empty line that isn't a header and has no marker isn't read as a diff: it comes
 *   back unchanged.
 */
export function dedentDiff(text: string): string {
	const lines = text.split('\n');
	const body: boolean[] = [];
	let inHunk = false;
	for (const line of lines) {
		const header = isHeader(line, inHunk);
		if (header === 'hunk') inHunk = true;
		else if (header === 'file') inHunk = false;
		if (header) {
			body.push(false);
			continue;
		}
		if (line.replace(/\r$/, '') === '') {
			body.push(false);
			continue;
		}
		if (!MARKER.test(line[0])) return text;
		body.push(true);
		inHunk = true;
	}
	let prefix: string | undefined;
	for (const [i, line] of lines.entries()) {
		if (!body[i]) continue;
		const content = line.slice(1).replace(/\r$/, '');
		if (content.trim() === '') continue;
		const lead = /^[ \t]*/.exec(content)![0];
		prefix = prefix === undefined ? lead : common(prefix, lead);
		if (!prefix) return text;
	}
	if (!prefix) return text;
	const cut = prefix;
	return lines
		.map((line, i) => {
			if (!body[i]) return line;
			const content = line.slice(1);
			if (content.startsWith(cut)) return line[0] + content.slice(cut.length);
			// Blank after its marker: keeps the marker and any line ending.
			return line[0] + content.replace(/^[ \t]*/, '');
		})
		.join('\n');
}

const MARKER = /[-+ ]/;

/**
 * Tells what header `line` is: `hunk` for `@@`, `file` for what starts a file's part (`diff`,
 * `index`, git's mode and rename lines), `note` for `\ No newline…` and `---`/`+++` before a hunk's
 * lines; inside a hunk those two are a removed or added line.
 */
function isHeader(
	line: string,
	inHunk: boolean
): 'hunk' | 'file' | 'note' | undefined {
	if (line.startsWith('@@')) return 'hunk';
	if (line.startsWith('\\')) return 'note';
	if (!inHunk && /^(?:---|\+\+\+)(?: |\t|\r?$)/.test(line)) return 'note';
	if (FILE_HEADER.test(line)) return 'file';
	return undefined;
}

const FILE_HEADER =
	/^(?:diff |index |new file mode |deleted file mode |old mode |new mode |similarity index |dissimilarity index |rename from |rename to |copy from |copy to |Binary files |Only in )/;

/** Returns the start `a` and `b` share. */
function common(a: string, b: string): string {
	let i = 0;
	while (i < a.length && i < b.length && a[i] === b[i]) i++;
	return a.slice(0, i);
}
