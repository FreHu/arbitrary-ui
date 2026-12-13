// Ctrl+B and Ctrl+I in the field a markdown block opens in: stars put around the selection or the
// word at the cursor, or taken off where they already say so.
import { undo } from '@codemirror/commands';
import { EditorSelection } from '@codemirror/state';
import { describe, expect, it, onTestFinished } from 'vitest';
import { emphasize, liveMarkdown } from './live-markdown';

/** Opens a field on `text`, taken away after the test. */
function open(text: string) {
	const parent = document.createElement('div');
	document.body.append(parent);
	const view = liveMarkdown(parent, {
		text,
		caret: 0,
		label: 'Field',
		hint: '',
		tasks: { done: 'Done', open: 'Not done' },
		onchange: () => {},
		onsave: () => {},
		onclose: () => {},
		onfocus: () => {},
		onblur: () => {}
	});
	onTestFinished(() => {
		view.destroy();
		parent.remove();
	});
	return view;
}

/** Opens a field on `text` with `selection` (`[from, to]`) and runs `n`'s emphasis; gives the text and the selection after. */
function run(text: string, [from, to]: [number, number], n: 1 | 2) {
	const view = open(text);
	view.dispatch({ selection: EditorSelection.range(from, to) });
	emphasize(view, n);
	const r = view.state.selection.main;
	return {
		text: view.state.doc.toString(),
		selected: view.state.sliceDoc(r.from, r.to)
	};
}

describe('Ctrl+B and Ctrl+I', () => {
	it('put stars around the selection, which stays on the text', () => {
		expect(run('a big box', [2, 5], 2)).toEqual({
			text: 'a **big** box',
			selected: 'big'
		});
		expect(run('a big box', [2, 5], 1)).toEqual({
			text: 'a *big* box',
			selected: 'big'
		});
	});

	it('take the word the cursor is in', () => {
		expect(run('a big box', [3, 3], 2).text).toBe('a **big** box');
	});

	it('put the stars down to type into, outside a word', () => {
		expect(run('a  box', [2, 2], 2).text).toBe('a **** box');
	});

	it('take them off again, around the selection or selected with it', () => {
		expect(run('a **big** box', [4, 7], 2).text).toBe('a big box');
		expect(run('a **big** box', [2, 9], 2)).toEqual({
			text: 'a big box',
			selected: 'big'
		});
		expect(run('a *big* box', [3, 6], 1).text).toBe('a big box');
	});

	it('are each one step back on undo, however soon one follows the other', () => {
		const view = open('big');
		view.dispatch({ selection: EditorSelection.cursor(1) });
		emphasize(view, 1);
		emphasize(view, 2);
		expect(view.state.doc.toString()).toBe('***big***');
		undo(view);
		expect(view.state.doc.toString()).toBe('*big*');
	});

	it('tell bold from italic among three stars', () => {
		expect(run('**big**', [2, 5], 1).text).toBe('***big***');
		expect(run('***big***', [3, 6], 1).text).toBe('**big**');
		expect(run('***big***', [3, 6], 2).text).toBe('*big*');
		expect(run('*big*', [1, 4], 2).text).toBe('***big***');
	});
});
