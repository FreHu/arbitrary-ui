// Reads Mermaid's mind maps (```mermaid with `mindmap`) into a tree: the syntax by Mermaid's documentation
// (https://mermaid.js.org/syntax/mindmap.html). A line's parent is the nearest earlier line indented less,
// as Mermaid reads it, so only the indents relative to each other count. Icons (`::icon(…)`) and classes
// (`:::urgent`) are read and left out. A line it can't read, or a second root, makes the whole map
// unread, and the block shows as its code.

import { mermaidText } from './source-lines';

/** Names a node's outline: `[ ]` square, `( )` rounded, `(( ))` circle, `)) ((` bang, `) (` cloud, `{{ }}` hexagon. */
export type MindmapShape =
	| 'square'
	| 'rounded'
	| 'circle'
	| 'bang'
	| 'cloud'
	| 'hexagon'
	| 'default';

export interface MindmapNode {
	text: string;
	shape: MindmapShape;
	children: MindmapNode[];
}

export interface Mindmap {
	root: MindmapNode;
	/** Counts its nodes, the root among them. */
	count: number;
}

/** Maps each opening bracket to its shape and the bracket that closes it, longest first. */
const BRACKETS: [open: string, close: string, shape: MindmapShape][] = [
	['((', '))', 'circle'],
	['))', '((', 'bang'],
	['{{', '}}', 'hexagon'],
	['(', ')', 'rounded'],
	[')', '(', 'cloud'],
	['[', ']', 'square']
];

/** Reads a label as Mermaid writes it: quotes and markdown off, `<br>` a line break, tags left out. */
const text = (raw: string) =>
	mermaidText(raw, { tags: true, icons: true, collapseSpaces: true });

/**
 * Joins a label in quotes that runs over several lines (a markdown string may) into one line, its
 * line breaks kept. Returns each line with its indent as written.
 */
function joinedLines(source: string): string[] {
	const out: string[] = [];
	let open: string | undefined;
	for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
		if (open !== undefined) open += `\n${line.trim()}`;
		else if (!line.trim() || line.trim().startsWith('%%')) continue;
		else open = line.trimEnd();
		if ((open.match(/"/g)?.length ?? 0) % 2 === 0) {
			out.push(open);
			open = undefined;
		}
	}
	if (open !== undefined) out.push(open);
	return out;
}

/** Reads a node's line, its icon and classes taken off: its shape and text, or undefined when it isn't one. */
export function readNode(
	line: string
): { text: string; shape: MindmapShape } | undefined {
	const s = line
		.replace(/\s*::icon\([^)]*\)\s*$/, '')
		.replace(/\s*:::[\w\s-]*$/, '')
		.trim();
	if (!s) return undefined;
	const at = s.search(/[()[\]{}]/);
	if (at < 0) return { text: text(s), shape: 'default' };
	const rest = s.slice(at);
	// The longest opening bracket wins, as in Mermaid: `((` opens a circle, never a rounded box.
	const bracket = BRACKETS.find(([open]) => rest.startsWith(open));
	if (
		!bracket
		|| !rest.endsWith(bracket[1])
		|| rest.length < bracket[0].length + bracket[1].length
	)
		return undefined;
	const [open, close, shape] = bracket;
	const inner = rest.slice(open.length, rest.length - close.length).trim();
	const quoted =
		inner.length >= 2 && inner.startsWith('"') && inner.endsWith('"');
	// Unquoted, the text can't hold its own closing bracket: Mermaid would end the label there.
	if (!quoted && inner.includes(close[0])) return undefined;
	if (!inner) return undefined;
	return { text: text(inner), shape };
}

/** Returns the mind map `source` holds, or undefined when it isn't one this reads whole. */
export function parseMindmap(source: string): Mindmap | undefined {
	const lines = joinedLines(source);
	if (!/^mindmap\s*$/.test(lines.shift()?.trim() ?? '')) return undefined;
	let root: MindmapNode | undefined;
	let count = 0;
	/** Holds the last node's ancestors and itself, each indented more than the one before. */
	const stack: { indent: number; node: MindmapNode }[] = [];
	for (const line of lines) {
		const body = line.trim();
		// An icon or classes on a line of their own belong to the node above.
		if (/^::icon\([^)]*\)$/.test(body) || /^:::[\w\s-]*$/.test(body)) {
			if (!root) return undefined;
			continue;
		}
		const read = readNode(body);
		if (!read) return undefined;
		const node: MindmapNode = { ...read, children: [] };
		const indent = line.length - line.trimStart().length;
		while (stack.length && stack.at(-1)!.indent >= indent) stack.pop();
		const parent = stack.at(-1)?.node;
		if (parent) parent.children.push(node);
		else if (root) return undefined;
		else root = node;
		stack.push({ indent, node });
		count++;
	}
	return root && { root, count };
}
