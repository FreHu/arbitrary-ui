// Draws a list in a markdown field as the page draws it, so that nothing moves as the field opens: a box, a dot or
// a number stands in the margin in place of the markup, and a line that wraps goes on under its text.
import { Decoration, WidgetType, type EditorView } from '@codemirror/view';
import { EditorSelection, type EditorState } from '@codemirror/state';
import { isBlank, itemsIn, type Item } from './list-text';

/** Holds a drawn range of the text, before it is sorted among the others. */
export interface Drawn {
	from: number;
	to: number;
	deco: Decoration;
}

/** Draws an item's dot, or its number. */
class Mark extends WidgetType {
	readonly isMark = true;
	readonly text: string;
	constructor(text: string) {
		super();
		this.text = text;
	}
	eq(other: Mark) {
		return other.text === this.text;
	}
	toDOM() {
		const mark = document.createElement('span');
		mark.className = `cm-lp-mark${this.text ? '' : ' cm-lp-dot'}`;
		mark.textContent = this.text;
		mark.setAttribute('aria-hidden', 'true');
		return mark;
	}
}

/** Lists the items the field draws in place of their markup: not those in a quote, whose lines have their own look. */
const drawnItems = (state: EditorState) =>
	itemsIn(state.doc.toJSON().map((t) => ({ t }))).filter((i) => !i.quote);

/** Tells whether an item's markup shows as written: something is selected from inside it, or the cursor is there. */
const shows = (state: EditorState, from: number, start: number) =>
	state.selection.ranges.some(
		(r) =>
			(r.head >= from && r.head < start)
			|| (r.anchor >= from && r.anchor < start)
	);

/**
 * Draws the lists of the text. `box` makes a task's box, given whether it is done and where its `[` is; lines in
 * `skip` are drawn otherwise (code).
 */
export function drawLists(
	state: EditorState,
	box: (done: boolean, at: number) => WidgetType,
	skip: (from: number) => boolean
): Drawn[] {
	const out: Drawn[] = [];
	const items = drawnItems(state);
	const tasks = new Set(
		items.filter((i) => i.box !== undefined).map((i) => i.list)
	);
	const own = new Map(items.map((i) => [i.first, i]));
	/** Gives how far in the page sets an item's text: a list of tasks by their boxes, another by its marks. */
	const inset = (item: Item): string => {
		let boxes = 0;
		let marks = 0;
		for (let i: Item | undefined = item; i; i = i.parent)
			if (tasks.has(i.list)) boxes++;
			else marks++;
		return `calc(${boxes} * var(--au-task-inset) + ${marks} * var(--au-mark-inset))`;
	};
	const within = (n: number) =>
		items.findLast((i) => i.first <= n && i.last >= n);
	/** Tells whether a blank line is between two items of one list: the page leaves less than a line there. */
	const parts = (n: number) => {
		const next = items.find((i) => i.first > n);
		return (
			!!within(n)
			|| (!!next && items.some((i) => i.first < n && i.list === next.list))
		);
	};
	for (let n = 0; n < state.doc.lines; n++) {
		const line = state.doc.line(n + 1);
		if (isBlank({ t: line.text })) {
			if (parts(n)) out.push({ from: line.from, to: line.from, deco: gap });
			continue;
		}
		const item = own.get(n) ?? within(n);
		if (!item || skip(line.from)) continue;
		if (item.first !== n) {
			const space = line.from + /^[ \t]*/.exec(line.text)![0].length;
			out.push({
				from: line.from,
				to: line.from,
				deco: Decoration.line({
					attributes: { style: `padding-inline-start: ${inset(item)}` }
				})
			});
			if (space > line.from && !shows(state, line.from, space))
				out.push({ from: line.from, to: space, deco: Decoration.replace({}) });
			continue;
		}
		const isTask = tasks.has(item.list);
		const hangs = isTask ? 'var(--au-task-inset)' : 'var(--au-mark-inset)';
		const later =
			n > 0
			&& !isBlank({ t: state.doc.line(n).text })
			&& items.some((i) => i.list === item.list && i.first < n);
		out.push({
			from: line.from,
			to: line.from,
			deco: Decoration.line({
				class: `cm-lp-item${later ? ' cm-lp-item-next' : ''}`,
				attributes: {
					style: `padding-inline-start: ${inset(item)}; text-indent: calc(-1 * ${hangs}); --au-hangs: ${hangs}`
				}
			})
		});
		const start = line.from + item.start;
		if (shows(state, line.from, start)) continue;
		const widget =
			item.box === undefined
				? new Mark(/^\d/.test(item.marker) ? `${item.marker} ` : '')
				: box(
						item.box !== ' ',
						line.from + line.text.lastIndexOf('[', item.start - 1)
					);
		out.push({
			from: line.from,
			to: start,
			deco: Decoration.replace({ widget })
		});
	}
	return out;
}

const gap = Decoration.line({ class: 'cm-lp-gap' });

/** Puts a cursor that landed on an item's mark, which is before its markup in the text, at the item's text. */
export function intoText(view: EditorView): boolean {
	const { main } = view.state.selection;
	const line = view.state.doc.lineAt(main.head);
	if (!main.empty || main.head !== line.from) return true;
	const item = drawnItems(view.state).find((i) => i.first === line.number - 1);
	if (!item) return true;
	const at = line.from + item.start;
	view.dispatch({
		selection: EditorSelection.single(at).replaceRange(
			EditorSelection.cursor(at, 1, undefined, main.goalColumn)
		)
	});
	return true;
}
