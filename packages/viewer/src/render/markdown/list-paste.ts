// Makes items of lines pasted into a list of a markdown field: each takes the list's marker and indentation, and
// keeps the tick and the nesting it was copied with.
import { cut, type ListKey } from './list-keys';
import { columns, isBlank, ListText, markup, type Item } from './list-text';

/** Matches the markup a pasted item starts with: markdown's, or the bullets and boxes other programs copy. */
const PASTED =
	/^([-+*•◦▪‣·–]|\d{1,9}[.)])?(?:[ \t]+|$)(?:\[([ xX])\](?:[ \t]+|$))?|^([☐☑☒✓✔])[ \t]*/;

/** Describes a pasted line: how deep it is nested, its text, and its box where it has one. */
interface Pasted {
	depth: number;
	words: string;
	box?: string;
	isItem: boolean;
}

/** Reads what was pasted, a line of text for each item; undefined where it holds code, which stays as it is. */
function read(pasted: string): Pasted[] | undefined {
	const lines = pasted.replace(/\r\n?/g, '\n').split('\n');
	if (lines.some((l) => /^\s*(?:`{3}|~{3})/.test(l))) return undefined;
	const out: Pasted[] = [];
	/** Holds the column of each level's items, and of the text of the last one. */
	const levels: number[] = [];
	let inner = 0;
	for (const line of lines) {
		const words = line.trimStart();
		if (!words.trim()) continue;
		const column = columns(line.slice(0, line.length - words.length));
		const m = PASTED.exec(words);
		const isItem = !!m && (m[1] !== undefined || m[3] !== undefined);
		const last = out.at(-1);
		// Text under an item, not one of its own: the item wrapped where it was copied from.
		if (!isItem && last?.isItem && column >= inner && column > 0) {
			last.words += ` ${words.trim()}`;
			continue;
		}
		while (levels.length && column < levels.at(-1)!) levels.pop();
		if (!levels.length || column > levels.at(-1)!) levels.push(column);
		const box = m?.[2] ?? (m?.[3] && (m[3] === '☐' ? ' ' : 'x'));
		out.push({
			depth: levels.length - 1,
			words: (isItem ? words.slice(m[0].length) : words).trim(),
			box: box?.toLowerCase(),
			isItem
		});
		inner = column + (m?.[1] ? m[1].length + 1 : 1);
	}
	return out;
}

/**
 * Pastes several lines on a list's item as items of that list. The first goes on where the cursor is; items pasted
 * after an item's text come after that item. An empty item takes even a single item pasted, with its tick. Gives
 * undefined for anything else, which pastes as it is.
 */
export const pasteItems =
	(pasted: string): ListKey =>
	(was) => {
		const text = new ListText(cut(was));
		const [n] = text.range();
		const item = text.itemAt(n);
		const lines = read(pasted);
		if (!item || !lines?.length || text.code().has(text.lines[n]))
			return undefined;
		const empty = !item.line.t.slice(item.start).trim();
		if (lines.length === 1 && !(empty && lines[0].isItem)) return undefined;
		const line = text.lines[n];
		if (n === item.first && text.column < item.start)
			text.put(line, item.start);
		const after = line.t.slice(text.column);
		/** Gives the box a pasted line gets: its own, else an open one where the list has them. */
		const boxOf = (p: Pasted) =>
			p.box ?? (item.box === undefined ? undefined : ' ');
		const [first, ...rest] = lines;
		let add = lines;
		if (empty) {
			item.line.t =
				item.quote
				+ item.indent
				+ markup(item.marker, item.gap, boxOf(first))
				+ first.words;
			add = rest;
		} else if (!first.isItem || after.trim()) {
			line.t = line.t.slice(0, text.column) + first.words;
			add = rest;
		} else line.t = line.t.slice(0, text.column).trimEnd();
		const indents = [item.indent];
		const parted = apart(text, item);
		let at = n;
		for (const { depth, ...p } of add) {
			const above = text.itemAt(at)!;
			while (indents.length > depth + 1) indents.pop();
			if (indents.length < depth + 1) indents.push(text.indentUnder(above));
			if (parted) text.lines.splice(++at, 0, { t: item.quote.trimEnd() });
			const marks = markup(item.marker, item.gap, boxOf({ depth, ...p }));
			text.lines.splice(++at, 0, {
				t: item.quote + indents.at(-1)! + marks + p.words
			});
		}
		const last = text.lines[at];
		const end = last.t.length;
		last.t += empty ? '' : after;
		text.put(last, end);
		text.renumber();
		return text.done();
	};

/** Tells whether a blank line parts the item from the one before it. */
const apart = (text: ListText, item: Item) =>
	item.first > 1
	&& isBlank(text.lines[item.first - 1])
	&& !!text.itemAt(item.first - 2)
	&& text.itemAt(item.first - 2)!.list === item.list;
