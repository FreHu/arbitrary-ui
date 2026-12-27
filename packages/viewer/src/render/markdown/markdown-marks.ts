// Writes what Ctrl+B, Ctrl+I and Ctrl+K write in the field a markdown block opens in: stars or a
// link's brackets put around the selection or the word at the cursor. Stars come off where they are
// already, and Ctrl+K in a link selects its address. Draws nothing and takes a view, or a state with
// where to send its change.
import { isolateHistory } from '@codemirror/commands';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import {
	EditorSelection,
	type ChangeSpec,
	type EditorState,
	type SelectionRange,
	type Transaction
} from '@codemirror/state';

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode'];

/** Takes what a key's function reads and writes: a view, or a state in a spec. */
export interface Target {
	state: EditorState;
	dispatch: (transaction: Transaction) => void;
}

/** Counts the `*` right before `at` (`dir` -1) or right after it (1), up to three. */
function stars(text: string, at: number, dir: -1 | 1) {
	let n = 0;
	while (n < 3 && text[dir < 0 ? at - 1 - n : at + n] === '*') n++;
	return n;
}

/** Reads the markdown of the whole text, as far as a second allows. */
const treeOf = (state: EditorState) =>
	ensureSyntaxTree(state, state.doc.length, 1000) ?? syntaxTree(state);

/** Names what holds code: markup in it is written as it is, so nothing formats it. */
const CODE = new Set(['FencedCode', 'CodeBlock', 'InlineCode']);

/** Tells whether either end of `range` is in code. */
function inCode(state: EditorState, range: SelectionRange) {
	const tree = treeOf(state);
	return [
		tree.resolveInner(range.from, 1),
		tree.resolveInner(range.to, -1)
	].some((node) => {
		for (let n: typeof node | null = node; n; n = n.parent)
			if (CODE.has(n.name)) return true;
		return false;
	});
}

/** Tells whether a link has an address or a label: `[sic]` is read as one too, but is only words. */
const written = (link: SyntaxNode) =>
	link.getChildren('LinkMark').length > 2 || !!link.getChild('LinkLabel');

/**
 * Tells whether stars at `from` or `to` would go into an address: inside one that stands on its own,
 * or anywhere after the text of a link or an image.
 */
function inAddress(state: EditorState, from: number, to: number) {
	const tree = treeOf(state);
	return [from, to].some((at) => {
		for (
			let n: SyntaxNode | null = tree.resolveInner(at, -1);
			n;
			n = n.parent
		) {
			const within = at > n.from && at < n.to;
			if (n.name === 'Link' || n.name === 'Image') {
				if (within && written(n) && at >= n.getChildren('LinkMark')[1].to)
					return true;
			} else if (within && ADDRESS_NODES.has(n.name)) return true;
		}
		return false;
	});
}

/**
 * Makes each selection bold (`n` 2, `**`) or italic (`n` 1, `*`), or takes it off where the stars
 * around it (or selected with it) say it is: one or three stars are italic, two or three bold. A
 * cursor takes the word it is in; outside a word, it puts the stars down with the cursor between
 * them, to type into.
 */
export function emphasize(target: Target, n: 1 | 2): boolean {
	const text = target.state.doc.toString();
	const marks = '*'.repeat(n);
	const has = (count: number) => (n === 1 ? count % 2 === 1 : count >= 2);
	return format(target, (range, from, to) => {
		if (inAddress(target.state, from, to)) return { range };
		if (from === to) {
			// Stars put down here and nothing typed between them yet come off again.
			if (has(Math.min(stars(text, from, -1), stars(text, from, 1))))
				return {
					changes: { from: from - n, to: from + n },
					range: EditorSelection.cursor(from - n)
				};
			return {
				changes: { from, insert: marks + marks },
				range: EditorSelection.cursor(from + n)
			};
		}
		// The stars selected along with the text: `**bold**` taken whole.
		const inside = Math.min(stars(text, from, 1), stars(text, to, -1));
		if (to - from > 2 * inside && has(inside))
			return {
				changes: [
					{ from, to: from + n },
					{ from: to - n, to }
				],
				range: EditorSelection.range(range.from, range.to - 2 * n)
			};
		const around = Math.min(stars(text, from, -1), stars(text, to, 1));
		if (has(around))
			return {
				changes: [
					{ from: from - n, to: from },
					{ from: to, to: to + n }
				],
				range: EditorSelection.range(range.from - n, range.to - n)
			};
		return {
			changes: [
				{ from, insert: marks },
				{ from: to, insert: marks }
			],
			range: EditorSelection.range(range.from + n, range.to + n)
		};
	});
}

/**
 * Changes each selection as `each` says, given what it covers: the word a cursor is in, or the cursor
 * where there is none. Spaces at a selection's ends stay outside what it covers, as markdown closes
 * no bold after a space; spaces alone are left as they are. Code is left as it is: markup in it is
 * written, not drawn. Each change is its own step back on Ctrl+Z, however soon after the last one.
 * Takes the key whatever it changed, so it goes no further (VS Code's own keys).
 */
function format(
	target: Target,
	each: (
		range: SelectionRange,
		from: number,
		to: number
	) => { changes?: ChangeSpec; range: SelectionRange }
): boolean {
	const { state } = target;
	const change = state.changeByRange((range) => {
		if (inCode(state, range)) return { range };
		let { from, to } = range;
		if (from === to) {
			const word = state.wordAt(from);
			if (word) ({ from, to } = word);
			return each(range, from, to);
		}
		const selected = state.sliceDoc(from, to);
		from = to - selected.trimStart().length;
		to = from + selected.trim().length;
		if (from === to) return { range };
		return each(EditorSelection.range(from, to), from, to);
	});
	target.dispatch(
		state.update({
			...change,
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
			userEvent: 'input.format'
		})
	);
	return true;
}

/** Names what holds an address that stands on its own: bare, in angle brackets, or a label's definition. */
const ADDRESS_NODES = new Set(['URL', 'Autolink', 'LinkReference']);

/** Matches a web address selected alone: it becomes the link's address, not its text. */
const ADDRESS = /^(?:https?:\/\/|mailto:)\S+$/;

/**
 * Finds the link, written with an address or a label, that holds all of `from`–`to`, with where its
 * text and its address lie; a label stands for an address, so such a link has none here. Gives
 * `'across'` where the two only partly meet, or the place is inside an image: a link put there would
 * write broken markdown.
 */
function linkAt(state: EditorState, from: number, to: number) {
	const found: SyntaxNode[] = [];
	treeOf(state).iterate({
		from,
		to,
		enter: (node) => {
			if (node.name !== 'Link' && node.name !== 'Image') return;
			// A cursor at either end of one is beside it, not in it.
			if (from < node.to && to > node.from) found.push(node.node);
		}
	});
	let across = false;
	// Outer ones first: a link around an image is the one to take off.
	for (const node of found) {
		if (node.name === 'Image') {
			across ||= from > node.from || to < node.to;
			continue;
		}
		if (!written(node)) continue;
		const [open, close, paren] = node.getChildren('LinkMark');
		if (from < node.from || to > node.to) across = true;
		else {
			const url = node.getChild('URL');
			return {
				from: node.from,
				to: node.to,
				textFrom: open.to,
				textTo: close.from,
				// An empty address is the place right after its `(`.
				address: paren && {
					from: url?.from ?? paren.to,
					to: url?.to ?? paren.to
				}
			};
		}
	}
	return across ? 'across' : undefined;
}

/**
 * Finds the address standing on its own that `from`–`to` lies in: where it is, with its angle
 * brackets if it has them, and where the address itself is. Gives `'across'` where a link around the
 * two would nest or cut it, or in a label's definition.
 */
function addressAt(state: EditorState, from: number, to: number) {
	const found: SyntaxNode[] = [];
	treeOf(state).iterate({
		from,
		to,
		enter: (node) => {
			if (!ADDRESS_NODES.has(node.name)) return;
			if (from < node.to && to > node.from) found.push(node.node);
		}
	});
	const node = found[0];
	if (!node) return undefined;
	const inside = from >= node.from && to <= node.to;
	// A bare address is a fine part of a link's text; one in brackets is a link already.
	if (!inside)
		return node.name === 'URL' && from <= node.from && to >= node.to
			? undefined
			: 'across';
	const url = node.name === 'Autolink' ? node.getChild('URL') : node;
	if (!url || node.name === 'LinkReference') return 'across';
	return { from: node.from, to: node.to, url: { from: url.from, to: url.to } };
}

/**
 * Makes each selection a link (Ctrl+K): `[text]()`, the cursor where the address goes. A web
 * address selected whole becomes the address, the cursor where the text goes. A cursor takes the
 * word it is in, else puts `[]()` down to type into.
 *
 * In what is a link already, it selects the address, to type over or copy: a cursor or part of a
 * link selects the one in its parentheses, part of a bare address selects that. A link selected whole
 * goes back to its text. A selection that would nest one link in another is left as it is.
 */
export function linkify(target: Target): boolean {
	return format(target, (range, from, to) => {
		const { state } = target;
		const select = (at: { from: number; to: number }) => ({
			range: EditorSelection.range(at.from, at.to)
		});
		const link = linkAt(state, from, to);
		if (link === 'across') return { range };
		if (link) {
			const { textFrom, textTo, address } = link;
			if (from === link.from && to === link.to)
				return {
					changes: [
						{ from, to: textFrom },
						{ from: textTo, to }
					],
					range: EditorSelection.range(from, from + textTo - textFrom)
				};
			return address ? select(address) : { range };
		}
		const address = addressAt(state, from, to);
		if (address === 'across') return { range };
		if (address && (from > address.from || to < address.to))
			return select(address.url);
		if (address) ({ from, to } = address);
		const selected = address
			? state.sliceDoc(address.url.from, address.url.to)
			: state.sliceDoc(from, to);
		if (ADDRESS.test(selected))
			return {
				changes: { from, to, insert: `[](${selected})` },
				range: EditorSelection.cursor(from + 1)
			};
		// An address without its scheme (`www.`, an email) would read as a file's path.
		if (address) return { range };
		const insert = `[${selected}]()`;
		return {
			changes: { from, to, insert },
			range: EditorSelection.cursor(
				from === to ? from + 1 : from + insert.length - 1
			)
		};
	});
}
