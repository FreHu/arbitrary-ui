// Reads the lists in a markdown text line by line, for the keys that change them (list-keys.ts): which lines
// are items, what lies under each, and how the text indents and numbers them. A change works on the lines and
// is written back with everything around it as it was.

/** Holds a line of the text; kept as the same object while lines move around it. */
export interface Line {
	t: string;
}

/** Points into a line by how far its end is, which holds while the markup before the text changes. */
interface Point {
	line: Line;
	back: number;
	/** Says it is at the line's start and stays there: the end of a selection of whole lines. */
	start?: boolean;
}

/** Holds a text with what is selected in it; `anchor` equals `head` where that is only a cursor. */
export interface Selected {
	text: string;
	anchor: number;
	head: number;
}

/** Describes a list's item: its line, its markup and what lies under it. */
export interface Item {
	line: Line;
	/** Holds the numbers of its first line and of the last that is its own, sub-items included. */
	first: number;
	last: number;
	/** Holds the `>` before it, in a quote. */
	quote: string;
	indent: string;
	/** Holds `-`, `*`, `+`, or a number with its `.` or `)`. */
	marker: string;
	gap: string;
	/** Holds what its box holds, `x` or a space; undefined for an item without one. */
	box?: string;
	/** Counts the characters before its text. */
	start: number;
	/** Holds the column its own text starts in, box aside: what is under it is indented at least so far. */
	inner: number;
	parent?: Item;
	children: Item[];
	/** Tells the lists on one level apart. */
	list: number;
}

const QUOTE = /^(?: {0,3}>[ \t]?)*/;
const ITEM =
	/^([ \t]*)([-+*]|\d{1,9}[.)])(?:([ \t]+)(?:\[([ xX])\](?:[ \t]+|$))?|$)/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const FENCE = /^[ \t]*(`{3,}|~{3,})/;
/** Matches a line that is no text to make an item of: a heading, a table's row, a rule, HTML. */
const NO_TEXT = /^\s*(?:#{1,6}(?:\s|$)|\||<|`{3}|~{3}|\[[^\]]+\]:)/;
/** Matches a line that ends the paragraph above it without a blank line. */
const BREAKS = /^ {0,3}(?:#{1,6}(?:[ \t]|$)|`{3}|~{3})/;

/** Counts the columns white space takes, a tab reaching the next fourth. */
export function columns(space: string) {
	let n = 0;
	for (const c of space) n += c === '\t' ? 4 - (n % 4) : 1;
	return n;
}

export const isBlank = (line: Line) =>
	!line.t.slice(QUOTE.exec(line.t)![0].length).trim();

/** Counts the columns a line is indented by, in its quote. */
const indentOf = ({ t }: Line) =>
	columns(/^[ \t]*/.exec(t.slice(QUOTE.exec(t)![0].length))![0]);

const depthOf = (quote: string) => quote.split('>').length;

/** Tells what kind of list a marker makes: another character starts another list. */
export const kindOf = (marker: string) => marker.replace(/\d+/, '1');
const isNumbered = (marker: string) => /^\d/.test(marker);

/** Lists the items of all lists in the text, in its order. */
export function itemsIn(lines: readonly Line[]): Item[] {
	const items: Item[] = [];
	let open: Item[] = [];
	let fence: string | undefined;
	let blank = true;
	let list = 0;
	let depth = 1;
	/** Remembers the item a line just left, the outermost: where none is around the line, its next in the list. */
	let before: Item | undefined;
	const leave = (column: number) => {
		while (open.length && column < open.at(-1)!.inner) before = open.pop();
	};
	for (const [n, line] of lines.entries()) {
		const quote = QUOTE.exec(line.t)![0];
		const rest = line.t.slice(quote.length);
		if (!rest.trim()) {
			blank = true;
			continue;
		}
		if (depthOf(quote) !== depth) {
			open = [];
			before = fence = undefined;
			depth = depthOf(quote);
		}
		const column = columns(/^[ \t]*/.exec(rest)![0]);
		const own = () => {
			for (const item of open) item.last = n;
			blank = false;
		};
		if (fence) {
			if (rest.trim().startsWith(fence) && !rest.trim().replace(/^[`~]+/, ''))
				fence = undefined;
			own();
			continue;
		}
		const m = RULE.test(rest) ? null : ITEM.exec(rest);
		if (!m) {
			// Text right under an item goes on with it, however it is indented.
			if (blank || BREAKS.test(rest)) {
				leave(column);
				if (!open.length) before = undefined;
			}
			fence = FENCE.exec(rest)?.[1];
			own();
			continue;
		}
		const [whole, indent, marker, gap = '', box] = m;
		before = undefined;
		leave(column);
		const parent = open.at(-1);
		const last = parent ? parent.children.at(-1) : before;
		const spaces = columns(gap);
		const item: Item = {
			line,
			first: n,
			last: n,
			quote,
			indent,
			marker,
			gap,
			box,
			start: quote.length + whole.length,
			inner: column + marker.length + (spaces > 4 || !spaces ? 1 : spaces),
			parent,
			children: [],
			list: last && kindOf(last.marker) === kindOf(marker) ? last.list : ++list
		};
		parent?.children.push(item);
		items.push(item);
		open.push(item);
		own();
	}
	return items;
}

/** Gives an item's markup without its indentation: `- [ ] `. */
export const markup = (marker: string, gap = ' ', box?: string) =>
	marker + (gap || ' ') + (box === undefined ? '' : `[${box}] `);

/** Says how an ordered list counts: up by one, the same number each time, or neither. */
type Counting = 'up' | 'same' | 'odd';
const numberOf = (i: Item) => Number.parseInt(i.marker, 10);
const counting = (all: Item[]): Counting => {
	const [a, b] = all.map(numberOf);
	if (all.length > 1 && all.every((i) => numberOf(i) === a) && a === b)
		return 'same';
	return all.every((i, n) => numberOf(i) === a + n) ? 'up' : 'odd';
};

/** Groups the items by the list they are in. */
const listsOf = (items: Item[]) => {
	const lists = new Map<number, Item[]>();
	for (const i of items) lists.set(i.list, [...(lists.get(i.list) ?? []), i]);
	return [...lists.values()];
};

/** Holds a text's lines while a key changes them, with the selection going along. */
export class ListText {
	lines: Line[];
	anchor: Point;
	head: Point;
	/** Remembers the lists as they were. */
	readonly #was: { all: Item[]; counts: Counting; from: number }[];

	constructor({ text, anchor, head }: Selected) {
		this.lines = text.split('\n').map((t) => ({ t }));
		this.anchor = this.#point(anchor);
		this.head = this.#point(head);
		if (anchor === head) this.head = this.anchor;
		else
			for (const p of [this.anchor, this.head])
				p.start = p.back === p.line.t.length;
		this.#was = listsOf(this.items()).map((all) => ({
			all,
			counts: counting(all),
			from: numberOf(all[0])
		}));
	}

	#point(at: number): Point {
		let left = at;
		for (const line of this.lines) {
			if (left <= line.t.length) return { line, back: line.t.length - left };
			left -= line.t.length + 1;
		}
		return { line: this.lines.at(-1)!, back: 0 };
	}

	/** Gives the text `after` some lines of this one were taken out, its lists numbered anew, the cursor at `at`. */
	replaced(after: string, at: number): Selected {
		const next = after.split('\n');
		let first = 0;
		while (first < next.length && next[first] === this.lines[first].t) first++;
		let last = 0;
		while (
			last < next.length - first
			&& next.at(-1 - last) === this.lines.at(-1 - last)!.t
		)
			last++;
		// The line that is left of those cut into stands for the first of them.
		this.lines = next.map((t, n) => {
			const line =
				n < next.length - last
					? this.lines[n]
					: this.lines[this.lines.length - next.length + n];
			line.t = t;
			return line;
		});
		this.anchor = this.head = this.#point(at);
		this.renumber();
		return this.done();
	}

	items = () => itemsIn(this.lines);

	/** Lists the lines of code, fences included. */
	code(): Set<Line> {
		const code = new Set<Line>();
		let fence: string | undefined;
		for (const line of this.lines) {
			const rest = line.t.slice(QUOTE.exec(line.t)![0].length);
			const mark = FENCE.exec(rest)?.[1];
			if (fence ?? mark) code.add(line);
			if (!fence) fence = mark;
			else if (rest.trim().startsWith(fence) && !/[^`~]/.test(rest.trim()))
				fence = undefined;
		}
		return code;
	}

	/** Tells whether a line is plain text, for an item to be made of it. */
	isText = (line: Line) => !NO_TEXT.test(line.t) && !RULE.test(line.t);

	/** Splits a line that is no item into its quote's `>` and its text. */
	plain(line: Line): [quote: string, text: string] {
		const quote = QUOTE.exec(line.t)![0];
		return [quote, line.t.slice(quote.length).trimStart()];
	}

	/** Gives the numbers of the first and the last line selected; a last one selected up to its start isn't. */
	range(): [number, number] {
		const a = this.lines.indexOf(this.anchor.line);
		const b = this.lines.indexOf(this.head.line);
		const [from, to] = [Math.min(a, b), Math.max(a, b)];
		const last = a > b ? this.anchor : this.head;
		return [from, to > from && last.back === last.line.t.length ? to - 1 : to];
	}

	/** Finds the item line `n` belongs to. */
	itemAt = (n: number, items = this.items()) =>
		items.findLast((i) => i.first <= n && i.last >= n);

	/** Counts the characters before the cursor in its line. */
	get column() {
		return this.head.line.t.length - this.head.back;
	}

	/** Puts the cursor `column` characters into a line. */
	put(line: Line, column: number) {
		this.anchor = this.head = {
			line,
			back: Math.max(0, line.t.length - column)
		};
	}

	/** Writes `indent` in place of the item's own over all its lines, and `marks` over its markup. */
	rewrite(item: Item, indent: string, marks: string) {
		const by = columns(indent) - columns(item.indent);
		for (let n = item.first; n <= item.last; n++) {
			const line = this.lines[n];
			if (isBlank(line)) continue;
			const quote = QUOTE.exec(line.t)![0];
			const rest = line.t.slice(quote.length);
			if (n === item.first)
				line.t = quote + indent + marks + line.t.slice(item.start);
			else if (rest.startsWith(item.indent))
				line.t = quote + indent + rest.slice(item.indent.length);
			else {
				const space = /^[ \t]*/.exec(rest)![0];
				line.t =
					quote
					+ ' '.repeat(Math.max(0, columns(space) + by))
					+ rest.slice(space.length);
			}
		}
		this.#widen(this.itemAt(item.first)!);
	}

	/** Indents what is under an item further where a wider marker would leave it outside: `9.` to `10.`. */
	#widen(item: Item) {
		const under = this.lines
			.slice(item.first + 1, item.last + 1)
			.concat(this.#left(item))
			.filter((l) => !isBlank(l) && indentOf(l) > columns(item.indent));
		const by = item.inner - Math.min(...under.map(indentOf));
		if (!under.length || by <= 0) return;
		for (const l of under) {
			const quote = QUOTE.exec(l.t)![0];
			l.t = quote + ' '.repeat(by) + l.t.slice(quote.length);
		}
	}

	/** Lists the lines after an item that are indented past it, but not far enough to be under it. */
	#left(item: Item) {
		const out: Line[] = [];
		for (const line of this.lines.slice(item.last + 1)) {
			if (isBlank(line) || indentOf(line) <= columns(item.indent)) break;
			out.push(line);
		}
		return out;
	}

	/**
	 * Finds the indentation the text gives an item under `parent`: its sub-items', else as far as the text's other
	 * nested items go, else up to the parent's text.
	 */
	indentUnder(parent: Item, items = this.items()): string {
		const own = parent.children.at(-1);
		if (own) return own.indent;
		const other = items.find((i) => i.parent);
		const width = parent.inner - columns(parent.indent);
		if (other?.indent.startsWith(other.parent!.indent)) {
			const step = other.indent.slice(other.parent!.indent.length);
			const wide = columns(parent.indent + step) - columns(parent.indent);
			if (wide >= width && wide < width + 4) return parent.indent + step;
		}
		return parent.indent + ' '.repeat(width);
	}

	/** Numbers the ordered lists the change made or reordered, each from where it started and in its own way. */
	renumber() {
		for (let again = true; again;) {
			again = false;
			for (const all of listsOf(this.items())) {
				if (!isNumbered(all[0].marker)) continue;
				const was = this.#was.find(
					(w) =>
						isNumbered(w.all[0].marker)
						&& w.all.some((i) => all.some((x) => x.line === i.line))
				);
				const same =
					was?.all.length === all.length
					&& all.every((i, n) => i.line === was.all[n].line);
				if (same) continue;
				const kept =
					was
					&& was.all.some(
						(i) =>
							i.parent?.line === all[0].parent?.line
							&& all.some((x) => x.line === i.line)
					);
				// The rest of a list cut in two counts on as it did; one whose first item is gone starts anew.
				const first = was?.all[0].line;
				if (
					kept
					&& first
					&& this.lines.includes(first)
					&& !all.some((i) => i.line === first)
				)
					continue;
				const counts = kept ? was.counts : 'up';
				if (counts === 'odd') continue;
				const from = kept ? was.from : 1;
				const wrong = all.find(
					(i, n) => numberOf(i) !== (counts === 'same' ? from : from + n)
				);
				if (!wrong) continue;
				const n = counts === 'same' ? from : from + all.indexOf(wrong);
				this.rewrite(
					wrong,
					wrong.indent,
					markup(wrong.marker.replace(/\d+/, String(n)), wrong.gap, wrong.box)
				);
				again = true;
				break;
			}
		}
	}

	/** Gives the text and the selection as they are now. */
	done(): Selected {
		const at = ({ line, back, start }: Point) => {
			let n = 0;
			for (const l of this.lines) {
				if (l === line) return start ? n : n + Math.max(0, l.t.length - back);
				n += l.t.length + 1;
			}
			return n - 1;
		};
		return {
			text: this.lines.map((l) => l.t).join('\n'),
			anchor: at(this.anchor),
			head: at(this.head)
		};
	}
}
