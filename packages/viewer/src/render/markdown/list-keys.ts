// Works out what a key does in a list of a markdown field: Enter goes on or leaves, Tab nests, Backspace joins.
// Pure functions from the text and its selection to those after; live-markdown.ts binds them to keys. Each gives
// undefined where the key isn't the list's: the editor's own then runs. One that changes nothing is the
// list's all the same, so the keyboard stays in the text.
import {
	isBlank,
	kindOf,
	ListText,
	markup,
	type Item,
	type Line,
	type Selected
} from './list-text';

export type ListKey = (was: Selected) => Selected | undefined;

/** Gives what an item starting right after `item` is marked with: its box empty, its number the next. */
const nextMarks = (item: Item) =>
	markup(
		item.marker.replace(/\d+/, (n) => String(Number(n) + 1)),
		item.gap,
		item.box && ' '
	);

/** Tells whether an item has neither text of its own nor anything under it. */
const isEmpty = (item: Item) =>
	!item.line.t.slice(item.start).trim() && item.first === item.last;

/** Tells whether a blank line parts an item from the one before it in its list, or a first item from the next. */
function isLoose(text: ListText, item: Item, items = text.items()) {
	const list = items.filter((i) => i.list === item.list);
	const at = list.findIndex((i) => i.line === item.line);
	const second = list.at(Math.max(at, 1));
	return !!second && isBlank(text.lines[second.first - 1]);
}

/**
 * Takes out what is selected, across items without leaving a marker as text: an item cut into keeps its own
 * markup, and one joined to another loses it.
 */
export function cut(was: Selected): Selected {
	const { text } = was;
	let from = Math.min(was.anchor, was.head);
	let to = Math.max(was.anchor, was.head);
	const items = new ListText(was).items();
	/** Finds the item line a place is in, with where the line and the item's text start. */
	const lineOf = (at: number) => {
		const line = text.lastIndexOf('\n', at - 1) + 1;
		const n = text.slice(0, line).split('\n').length - 1;
		const item = items.find((i) => i.first === n);
		return { line, item, start: line + (item?.start ?? 0) };
	};
	if (from > 0 || to < text.length) {
		const [a, b] = [lineOf(from), lineOf(to)];
		const whole = !!b.item && to <= b.start && b.line > a.line;
		if (a.item && from < a.start) {
			if (whole) [from, to] = [a.line, b.line];
			else if (to > a.start) from = a.start;
		} else if (whole && a.item) to = b.start;
	}
	return {
		text: text.slice(0, from) + text.slice(to),
		anchor: from,
		head: from
	};
}

/** Takes out a selection that reaches over several lines of a list (Backspace, Delete). */
function cutLines(was: Selected): Selected | undefined {
	const text = new ListText(was);
	const lines = [text.anchor.line, text.head.line];
	const items = text.items();
	if (lines[0] === lines[1] || !items.some((i) => lines.includes(i.line)))
		return undefined;
	const { text: after, head } = cut(was);
	const rest = new ListText(was);
	return rest.replaced(after, head);
}

/**
 * Starts the next item (Enter): what is after the cursor goes into it. On an empty item it leaves the list instead,
 * one level out, a blank line parting what is typed next from the list. Below an item with sub-items the new one is
 * the first of them, as they would otherwise become the new one's.
 */
export const nextItem: ListKey = (was) => {
	const text = new ListText(was.anchor === was.head ? was : cut(was));
	const [n] = text.range();
	const items = text.items();
	const item = text.itemAt(n, items);
	if (!item) return undefined;
	if (n === item.first && isEmpty(item)) return leave(text, item);
	// Another paragraph of the item, or code in it, goes on as it is.
	const between = text.lines.slice(item.first, n + 1);
	if (between.some(isBlank) || between.some((l) => /^[ \t]*[`~]{3}/.test(l.t)))
		return undefined;
	const { line } = text.lines[n] === item.line ? item : { line: text.lines[n] };
	const { column } = text;
	const lead = item.quote + item.indent;
	if (n === item.first && column <= item.start) {
		// At the text's start: an empty item above, and this one keeps its tick.
		const above = { t: lead + markup(item.marker, item.gap, item.box && ' ') };
		text.lines.splice(n, 0, above, ...gap(text, item));
	} else {
		const rest = line.t.slice(column).trimStart();
		const under = !rest && n === item.last ? undefined : item.children[0];
		const below = !rest && under?.first === n + 1 ? under : undefined;
		line.t = line.t.slice(0, column).trimEnd();
		const next = {
			t:
				(below
					? below.quote
						+ below.indent
						+ markup(below.marker, below.gap, below.box && ' ')
					: lead + nextMarks(item)) + rest
		};
		text.lines.splice(n + 1, 0, ...gap(text, item), next);
		text.put(next, next.t.length - rest.length);
	}
	text.renumber();
	return text.done();
};

/** Gives the blank line between two items of a list that has them. */
const gap = (text: ListText, item: Item) =>
	isLoose(text, item) ? [{ t: item.quote.trimEnd() }] : [];

/** Takes an empty item out of its list: up a level, or out of the last into a line of its own. */
function leave(text: ListText, item: Item): Selected {
	if (item.parent) return outdented(text, [item]);
	unmark(text, item);
	return text.done();
}

/** Turns an item into plain text, parted from the list by blank lines. */
function unmark(text: ListText, item: Item) {
	const { lines } = text;
	const blank = () => ({ t: item.quote.trimEnd() });
	item.line.t = item.quote + item.line.t.slice(item.start);
	const n = lines.indexOf(item.line);
	// What was under it moves out with it.
	const out = item.inner;
	for (const line of lines.slice(n + 1, item.last + 1)) {
		const rest = line.t.slice(item.quote.length);
		const space = /^ */.exec(rest)![0].length;
		if (!isBlank(line)) line.t = item.quote + rest.slice(Math.min(space, out));
	}
	const next = lines[n + 1];
	if (next && !isBlank(next)) lines.splice(n + 1, 0, blank());
	if (n > 0 && !isBlank(lines[n - 1])) lines.splice(n, 0, blank());
	text.put(item.line, item.quote.length);
}

/** Lists the items the selection touches, without those that go along with one they are under. */
function picked(text: ListText): Item[] {
	const [from, to] = text.range();
	const items = text.items();
	const first = text.itemAt(from, items);
	const all = items.filter(
		(i) => i === first || (i.first >= from && i.first <= to)
	);
	return all.filter((i) => {
		for (let p = i.parent; p; p = p.parent) if (all.includes(p)) return false;
		return true;
	});
}

/** Finds an item again after lines changed. */
const again = (text: ListText, item: Item) =>
	text.items().find((i) => i.line === item.line)!;

/** Gives the marker an item takes in the list of `sibling`: that list's kind, its own where there is none. */
const markerIn = (item: Item, sibling: Item | undefined) =>
	!sibling || kindOf(sibling.marker) === kindOf(item.marker)
		? item.marker
		: sibling.marker;

/** Puts the picked items under the one above them (Tab), with all that is under them. */
export const nestItems: ListKey = (was) => {
	const text = new ListText(was);
	const all = picked(text);
	if (!all.length) return undefined;
	for (const old of all) {
		const items = text.items();
		const item = items.find((i) => i.line === old.line)!;
		const above = items.findLast(
			(i) => i.first < item.first && i.parent === item.parent
		);
		if (!above || (!item.parent && !touches(text, above, item))) continue;
		// Picked items side by side go under the same one.
		text.rewrite(
			item,
			text.indentUnder(above, items),
			markup(markerIn(item, above.children.at(-1)), item.gap, item.box)
		);
	}
	text.renumber();
	return text.done();
};

/** Tells whether only blank lines are between two items. */
const touches = (text: ListText, above: Item, item: Item) =>
	text.lines.slice(above.last + 1, item.first).every(isBlank);

/** Takes the picked items one level out (Shift+Tab), with all that is under them. */
export const unnestItems: ListKey = (was) => {
	const text = new ListText(was);
	const all = picked(text);
	return all.length ? outdented(text, all) : undefined;
};

function outdented(text: ListText, all: Item[]): Selected {
	for (const old of all) {
		const item = again(text, old);
		if (!item.parent) continue;
		text.rewrite(
			item,
			item.parent.indent,
			markup(markerIn(item, item.parent), item.gap, item.box)
		);
	}
	text.renumber();
	return text.done();
}

/**
 * Takes back what is before an item's text (Backspace): its box, then its marker, then the line break before
 * it. An item under another has no plain text to become: it joins the line above once its box is gone. Markup
 * never stays behind as text.
 */
export const eraseBack: ListKey = (was) => {
	if (was.anchor !== was.head) return cutLines(was);
	const text = new ListText(was);
	const [n] = text.range();
	const item = text.itemAt(n);
	const { column } = text;
	if (item?.first !== n) return joinPlain(text, n);
	if (column > item.start) return undefined;
	const above = text.lines[n - 1];
	if (column === 0 && (!above || isBlank(above))) return undefined;
	if (column > 0 && item.box !== undefined) {
		text.rewrite(item, item.indent, markup(item.marker, item.gap));
		text.put(item.line, again(text, item).start);
	} else if (column > 0 && !item.parent) unmark(text, item);
	else joinAbove(text, item);
	text.renumber();
	return text.done();
};

/** Puts an item's text at the end of the line above it. */
function joinAbove(text: ListText, item: Item) {
	const n = text.lines.indexOf(item.line);
	let to = n - 1;
	while (to >= 0 && isBlank(text.lines[to])) to--;
	if (to < 0) return unmark(text, item);
	const above = text.lines[to];
	const at = above.t.length;
	above.t += item.line.t.slice(item.start);
	text.lines.splice(to + 1, n - to);
	text.put(above, at);
}

/**
 * Joins a plain line to the list's item above it, past the blank lines that parted them; the list goes on
 * after it as one.
 */
function joinPlain(text: ListText, n: number): Selected | undefined {
	const { lines } = text;
	const line = lines[n];
	if (text.column !== 0 || !n || !isBlank(lines[n - 1])) return undefined;
	let to = n - 1;
	while (to >= 0 && isBlank(lines[to])) to--;
	const items = text.items();
	const above = to >= 0 && text.itemAt(to, items);
	if (!above) return undefined;
	const loose = isLoose(text, above, items);
	const after = items.find((i) => i.first > n);
	const at = lines[to].t.length;
	lines[to].t += line.t;
	if (
		!loose
		&& after?.first === n + 2
		&& isBlank(lines[n + 1])
		&& kindOf(after.marker) === kindOf(above.marker)
	)
		lines.splice(n + 1, 1);
	lines.splice(to + 1, n - to);
	text.put(lines[to], at);
	text.renumber();
	return text.done();
}

/** Joins the next item to this line's end (Delete), its markup gone. */
export const eraseForward: ListKey = (was) => {
	if (was.anchor !== was.head) return cutLines(was);
	const text = new ListText(was);
	const [n] = text.range();
	const next = text.lines[n + 1];
	if (!next || text.column !== text.lines[n].t.length) return undefined;
	const items = text.items();
	const item = items.find((i) => i.line === next);
	if (!item || !text.itemAt(n, items)) return undefined;
	joinAbove(text, item);
	text.renumber();
	return text.done();
};

/**
 * Finds where Home goes on an item's line, as a place in the text: its text's start, and the line's from there.
 * `to` is where the editor's own would go; undefined leaves it to that.
 */
export function homeOf(was: Selected, to: number): number | undefined {
	const text = new ListText({ ...was, anchor: was.head });
	const [n] = text.range();
	const item = text.itemAt(n);
	if (item?.first !== n) return undefined;
	const line = was.head - text.column;
	const start = line + item.start;
	// Another row of a long item.
	if (to >= start) return undefined;
	return was.head === start ? line : start;
}

/**
 * Moves the picked items past the next one in their list (`by` 1) or the one before (-1), each with all that is
 * under it. At the list's end they stay.
 */
export const moveItems =
	(by: 1 | -1): ListKey =>
	(was) => {
		const text = new ListText(was);
		const items = text.items();
		const all = picked(text);
		if (!all.length) return undefined;
		const [first, last] = [all[0], all.at(-1)!];
		const list = items.filter((i) => i.list === first.list);
		const beside =
			list[list.findIndex((i) => i.line === (by > 0 ? last : first).line) + by];
		// Items picked from several lists have no one place to go.
		if (!beside || all.some((i) => i.list !== first.list)) return was;
		const [up, down] =
			by > 0
				? [
						[first.first, last.last],
						[beside.first, beside.last]
					]
				: [
						[beside.first, beside.last],
						[first.first, last.last]
					];
		const { lines } = text;
		// The blank lines between the two stay where they are.
		text.lines = [
			...lines.slice(0, up[0]),
			...lines.slice(down[0], down[1] + 1),
			...lines.slice(up[1] + 1, down[0]),
			...lines.slice(up[0], up[1] + 1),
			...lines.slice(down[1] + 1)
		];
		text.renumber();
		return text.done();
	};

/**
 * Makes the lines picked open todos (Ctrl+Shift+9): plain text and list items alike, those that are todos staying as they
 * are. Where all are already, ticks them, or clears them once all are done.
 */
export const toggleTodos: ListKey = (was) => {
	const text = new ListText(was);
	const [from, to] = text.range();
	const items = text.items();
	const code = text.code();
	const touched = new Set<Item>();
	/** Holds the plain lines to make items of, each with the lines that go on with it. */
	const plain: Line[][] = [];
	for (let n = from; n <= to; n++) {
		const line = text.lines[n];
		if (code.has(line)) continue;
		const item = text.itemAt(n, items);
		if (item) touched.add(item);
		else if (from === to) plain.push(paragraph(text, n, items));
		else if (!isBlank(line) && text.isText(line)) plain.push([line]);
	}
	const all = [...touched];
	if (!all.length && !plain.some((p) => p.length)) return was;
	if (!plain.length && all.every((i) => i.box !== undefined)) {
		const box = all.some((i) => i.box === ' ') ? 'x' : ' ';
		for (const i of all) {
			const at = i.line.t.lastIndexOf(']', i.start - 1);
			i.line.t = i.line.t.slice(0, at - 1) + box + i.line.t.slice(at);
		}
		return text.done();
	}
	for (const { line } of all) {
		const item = text.items().find((i) => i.line === line)!;
		if (item.box === undefined)
			text.rewrite(item, item.indent, markup(item.marker, item.gap, ' '));
	}
	// Marked as the list above is, for it to join that.
	const above = items.findLast((i) => i.first < from && !i.parent);
	const marker = !above || /^\d/.test(above.marker) ? '-' : above.marker;
	for (const [first, ...rest] of plain) {
		if (!first) continue;
		const [quote, words] = text.plain(first);
		first.t = `${quote}${marker} [ ] ${words}`;
		for (const line of rest) {
			const [q, more] = text.plain(line);
			line.t = `${q}  ${more}`;
		}
	}
	return text.done();
};

/** Lists the lines of the paragraph line `n` is in: they are one item. The line itself where it is blank. */
function paragraph(text: ListText, n: number, items: Item[]): Line[] {
	const { lines } = text;
	const line = lines[n];
	if (isBlank(line)) return [line];
	const goesOn = (i: number) =>
		!!lines[i]
		&& !isBlank(lines[i])
		&& text.isText(lines[i])
		&& !text.itemAt(i, items);
	if (!goesOn(n)) return [];
	let [first, last] = [n, n];
	while (goesOn(first - 1)) first--;
	while (goesOn(last + 1)) last++;
	return lines.slice(first, last + 1);
}

/** Matches a box typed at a line's start or after an item's marker, what comes before it held apart. */
const BOX_TYPED =
	/^((?: {0,3}>[ \t]?)*[ \t]*)((?:[-+*]|\d{1,9}[.)])[ \t]+)?\[([ xX]?)\]$/;

/** Makes a todo of a line as the space after `[]` at its start is typed, or after an item's marker. */
export const typedBox: ListKey = (was) => {
	const text = new ListText(was);
	const [n] = text.range();
	const line = text.lines[n];
	const { column } = text;
	const m = BOX_TYPED.exec(line.t.slice(0, column));
	if (was.anchor !== was.head || !m || text.code().has(line)) return undefined;
	const [, lead, marker = '- ', box] = m;
	const marks = `${lead}${marker}[${box || ' '}] `;
	line.t = marks + line.t.slice(column);
	text.put(line, marks.length);
	return text.done();
};

/** Gives a list with a new empty item after its last (Add item), marked as that is, the cursor in it. */
export function withNewItem(list: string): Selected | undefined {
	const text = new ListText({ text: list, anchor: 0, head: 0 });
	const items = text.items();
	const last = items.findLast((i) => !i.parent);
	if (!last) return undefined;
	const next = { t: last.quote + last.indent + nextMarks(last) };
	const blank = isLoose(text, last, items) ? [{ t: last.quote.trimEnd() }] : [];
	text.lines.splice(last.last + 1, 0, ...blank, next);
	text.put(next, next.t.length);
	return text.done();
}

/** Drops empty items typed at the end of a list, which `was` didn't have: Enter left them, waiting for text. */
export function withoutEmptyEnd(typed: string, was = ''): string {
	const lastIn = (s: string) => {
		const text = new ListText({ text: s, anchor: 0, head: 0 });
		const n = text.lines.findLastIndex((l) => !isBlank(l));
		const last = text.itemAt(n);
		return last?.first === n && isEmpty(last) ? { text, n } : undefined;
	};
	if (lastIn(was)) return typed;
	let now = typed;
	for (let end = lastIn(now); end; end = lastIn(now)) {
		const { text, n } = end;
		now = text.lines
			.slice(0, n)
			.map((l) => l.t)
			.join('\n')
			.trimEnd();
	}
	return now;
}

/**
 * Gives a list without its done items (Delete done items), each going with all that is under it; one with an open
 * todo under it stays, for that. Undefined where none goes.
 */
export function withoutDone(list: string): string | undefined {
	const text = new ListText({ text: list, anchor: 0, head: 0 });
	const goes = (item: Item): boolean =>
		item.box !== undefined && item.box !== ' ' && !hasOpen(item);
	const hasOpen = (item: Item): boolean =>
		item.children.some((i) => i.box === ' ' || hasOpen(i));
	const all = text.items();
	const done = all.filter(goes);
	if (!done.length) return undefined;
	const { lines } = text;
	const out = new Set(done.flatMap((i) => lines.slice(i.first, i.last + 1)));
	// The blank lines after an item go with it, and those before the last one.
	for (const { last } of done)
		for (let n = last + 1; lines[n] && isBlank(lines[n]); n++)
			out.add(lines[n]);
	text.lines = lines.filter((l) => !out.has(l));
	while (text.lines.length && isBlank(text.lines.at(-1)!)) text.lines.pop();
	text.renumber();
	return text.lines.map((l) => l.t).join('\n');
}
