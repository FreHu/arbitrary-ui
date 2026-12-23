// Ctrl+B, Ctrl+I and Ctrl+K in the field a markdown block opens in: stars or a link's brackets put
// around the selection or the word at the cursor, or taken off where they already say so.
import { undo } from '@codemirror/commands';
import { EditorSelection } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { describe, expect, it, onTestFinished } from 'vitest';
import { userEvent } from 'vitest/browser';
import { emphasize, linkify, liveMarkdown } from './live-markdown';

/** Opens a field on `text`, taken away after the test; `onclose` hears Esc, `files` lists the files beside. */
function open(
	text: string,
	onclose = () => {},
	files?: () => Promise<string[]>
) {
	const parent = document.createElement('div');
	document.body.append(parent);
	const view = liveMarkdown(parent, {
		text,
		caret: 0,
		label: 'Field',
		describedBy: '',
		files,
		names: {
			done: 'Done',
			open: 'Not done',
			language: 'Language',
			calloutKind: 'Callout kind',
			calloutTitle: (kind) => kind.charAt(0).toUpperCase() + kind.slice(1),
			codeBlock: 'Code block',
			table: 'Table',
			taskList: 'Task list',
			embed: 'File shown in place',
			column: (n) => `Column ${n}`
		},
		onchange: () => {},
		onsave: () => {},
		onclose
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

	it('Ctrl+K makes a link, the cursor where its address goes', () => {
		const at = (text: string, [from, to]: [number, number]) => {
			const view = open(text);
			view.dispatch({ selection: EditorSelection.range(from, to) });
			linkify(view);
			const r = view.state.selection.main;
			const doc = view.state.doc.toString();
			// The cursor as `|`, a selection between « and ».
			return r.empty
				? `${doc.slice(0, r.from)}|${doc.slice(r.to)}`
				: `${doc.slice(0, r.from)}«${doc.slice(r.from, r.to)}»${doc.slice(r.to)}`;
		};
		expect(at('see the docs', [8, 12])).toBe('see the [docs](|)');
		expect(at('see the docs', [9, 9])).toBe('see the [docs](|)');
		expect(at('see  now', [4, 4])).toBe('see [|]() now');
		// An address selected is the address; the text is typed.
		expect(at('at https://example.com', [3, 22])).toBe(
			'at [|](https://example.com)'
		);
		// A link selected whole goes back to its text.
		expect(at('[docs](https://x.org)', [0, 21])).toBe('«docs»');
	});

	it('draws a code block’s fences as its language, picked from a list narrowed by typing', async () => {
		const code = '```sql\nSELECT 1\n```\n\nAfter.';
		const view = open(code);
		// The cursor in the code: its fences are out of sight.
		view.dispatch({ selection: EditorSelection.cursor(8) });
		const lines = () =>
			[...view.contentDOM.querySelectorAll('.cm-line')].map(
				(l) => l.textContent
			);
		expect(lines()).toEqual(['SELECT 1', '', 'After.']);
		const language = () =>
			view.dom.querySelector<HTMLInputElement>('input.language')!;
		const options = () =>
			[...document.querySelectorAll('[role="option"]')].map((o) =>
				o.textContent?.trim()
			);
		expect(language().value).toBe('sql');

		// A click lists the languages; typing narrows them, those starting so first.
		await userEvent.click(language());
		expect(options()).toContain('sql');
		await userEvent.fill(language(), 'p');
		expect(options().slice(0, 3)).toEqual(['plain', 'powershell', 'py']);
		await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
		// Written once, though the row it was in goes as it is written; the keys back in the code.
		expect(view.state.doc.toString()).toBe(code.replace('```sql', '```py'));
		expect(view.hasFocus).toBe(true);

		// Esc puts back the name it had.
		await userEvent.click(language());
		await userEvent.fill(language(), 'zzz');
		await userEvent.keyboard('{Escape}{Escape}');
		expect(view.state.doc.toString()).toBe(code.replace('```sql', '```py'));

		// On the fence's line, it shows as written, to be typed.
		view.dispatch({ selection: EditorSelection.cursor(0) });
		expect(lines()[0]).toBe('```py');
	});

	it('draws a callout as its box, its kind a list of GitHub’s kinds written in the type’s letter case', async () => {
		const text = '> [!WARNING]\n> Zone C is **full**.\n\nAfter.';
		const view = open(text);
		// The cursor after the callout: its `>` and `[!WARNING]` are out of sight.
		view.dispatch({ selection: EditorSelection.cursor(text.length) });
		// A line as it reads: the kind's list as the kind picked.
		const shown = (l: Element) => {
			const copy = l.cloneNode(true) as Element;
			for (const s of copy.querySelectorAll('select'))
				s.replaceWith(l.querySelector('select')!.selectedOptions[0].text);
			return copy.textContent;
		};
		const lines = () =>
			[...view.contentDOM.querySelectorAll('.cm-line')].map((l) => ({
				text: shown(l),
				kind: l.getAttribute('data-callout')
			}));
		const kind = () =>
			view.dom.querySelector<HTMLSelectElement>(
				'select[aria-label="Callout kind"]'
			)!;
		expect(lines()).toEqual([
			{ text: 'Warning', kind: 'warning' },
			{ text: 'Zone C is full.', kind: 'warning' },
			{ text: '', kind: null },
			{ text: 'After.', kind: null }
		]);
		expect([...kind().options].map((o) => o.text)).toEqual([
			'Note',
			'Tip',
			'Important',
			'Warning',
			'Caution'
		]);

		await userEvent.selectOptions(kind(), 'tip');
		expect(view.state.doc.toString()).toBe(text.replace('WARNING', 'TIP'));
		expect(view.hasFocus).toBe(true);

		// On its first line, it shows as written, to be typed.
		view.dispatch({ selection: EditorSelection.cursor(2) });
		expect(lines()[0]).toEqual({ text: '> [!TIP]', kind: 'tip' });
	});

	it('keeps a callout type GitHub doesn’t draw, offered as written, its title after it', async () => {
		const text = '> [!todo] Count the shelves\n> Before noon.';
		const view = open(text);
		view.dispatch({ selection: EditorSelection.cursor(text.length) });
		const first = view.contentDOM.querySelector('.cm-line')!;
		expect(first.getAttribute('data-callout')).toBe('todo');
		expect(first.querySelector('.cm-lp-callout-title')?.textContent).toBe(
			'Count the shelves'
		);
		const kind = view.dom.querySelector<HTMLSelectElement>('select')!;
		expect([...kind.options].map((o) => o.value)).toEqual([
			'todo',
			'note',
			'tip',
			'important',
			'warning',
			'caution'
		]);
		expect(kind.value).toBe('todo');
		await userEvent.selectOptions(kind, 'caution');
		// Lower case, as it was written.
		expect(view.state.doc.toString()).toBe(text.replace('todo', 'caution'));
	});

	describe('writing a block from a list', () => {
		/** Opens an empty field with the keyboard in it. */
		async function typing(onclose = () => {}, files?: () => Promise<string[]>) {
			const view = open('', onclose, files);
			view.focus();
			return view;
		}
		const options = () =>
			[...document.querySelectorAll('.cm-tooltip-autocomplete li')].map(
				(li) => li.querySelector('.cm-completionLabel')?.textContent
			);
		/**
		 * Types `keys`, waits for the list (`listed`, where given), and picks its first with Enter: after
		 * CodeMirror's 75 ms in which Enter doesn't pick yet, so a hand typing fast doesn't pick by accident.
		 */
		async function pick(keys: string, listed?: string[]) {
			await userEvent.keyboard(keys);
			if (listed) await expect.poll(options).toEqual(listed);
			else await expect.poll(options).not.toEqual([]);
			await new Promise((r) => setTimeout(r, 150));
			await userEvent.keyboard('{Enter}');
		}
		/** Gives the text with the cursor in it, as `|`. */
		const after = (view: EditorView) => {
			const at = view.state.selection.main.head;
			const text = view.state.doc.toString();
			return `${text.slice(0, at)}|${text.slice(at)}`;
		};

		it('lists GitHub’s callout kinds after [!, a pick writing the callout with the cursor in it', async () => {
			const view = await typing();
			await pick('[[!wa', ['Warning']);
			expect(after(view)).toBe('> [!WARNING]\n> |');
			await userEvent.keyboard('Zone C is full.');
			expect(view.state.doc.toString()).toBe('> [!WARNING]\n> Zone C is full.');
		});

		it('lists blocks after / at a line’s start, a pick writing the block in place of the slash', async () => {
			const view = await typing();
			await userEvent.keyboard('/');
			await expect
				.poll(options)
				.toEqual([
					'Note',
					'Tip',
					'Important',
					'Warning',
					'Caution',
					'Code block',
					'Table',
					'Task list',
					'File shown in place'
				]);
			await pick('code');
			expect(after(view)).toBe('```\n|\n```');

			view.dispatch({ changes: { from: 0, to: view.state.doc.length } });
			await pick('/task');
			expect(after(view)).toBe('- [ ] |');
		});

		it('makes the block from what follows its keyword: a table’s columns or size, a fence’s language', async () => {
			const view = await typing();
			await pick('/table id,name,whatever', ['Table']);
			expect(after(view)).toBe(
				'| id | name | whatever |\n| --- | --- | --- |\n| | |  |  |'
			);

			view.dispatch({ changes: { from: 0, to: view.state.doc.length } });
			await pick('/table 3x2', ['Table']);
			expect(view.state.doc.toString().split('\n')).toHaveLength(4);
			// Its columns are named, the first selected: typing names it.
			await userEvent.keyboard('Sku');
			expect(view.state.doc.line(1).text).toBe('| Sku | Column 2 | Column 3 |');

			view.dispatch({ changes: { from: 0, to: view.state.doc.length } });
			await pick('/co sql', ['Code block']);
			expect(after(view)).toBe('```sql\n|\n```');

			// A keyword nothing starts with lists nothing: the line stays as typed.
			view.dispatch({ changes: { from: 0, to: view.state.doc.length } });
			await userEvent.keyboard('/usr/bin');
			await new Promise((r) => setTimeout(r, 300));
			expect(options()).toEqual([]);
		});

		it('Enter continues a task list and a callout; on an empty item it ends the list', async () => {
			const view = await typing();
			await pick('/task Count', ['Task list']);
			await userEvent.keyboard('{Enter}Label{Enter}');
			expect(after(view)).toBe('- [ ] Count\n- [ ] Label\n- [ ] |');
			// On the item left empty, the markup goes: the list has ended, and the text after it isn't its.
			await userEvent.keyboard('{Enter}');
			expect(after(view)).toBe('- [ ] Count\n- [ ] Label\n\n|');

			view.dispatch({ changes: { from: 0, to: view.state.doc.length } });
			await pick('/warning Full', ['Warning']);
			await userEvent.keyboard('{Enter}Move it.');
			expect(after(view)).toBe('> [!WARNING]\n> Full\n> Move it.|');
		});

		it('keeps the keyboard and nests on Tab, joins on Backspace, and takes each key back', async () => {
			const view = await typing();
			const button = document.createElement('button');
			view.dom.after(button);
			await userEvent.keyboard('- [[ ] Milk{Enter}Oat{Tab}');
			expect(after(view)).toBe('- [ ] Milk\n  - [ ] Oat|');
			await userEvent.keyboard('{Enter}Soy{Shift>}{Tab}{/Shift}');
			expect(after(view)).toBe('- [ ] Milk\n  - [ ] Oat\n- [ ] Soy|');
			await userEvent.keyboard('{Home}');
			expect(after(view)).toBe('- [ ] Milk\n  - [ ] Oat\n- [ ] |Soy');
			await userEvent.keyboard('{Backspace}{Backspace}{Backspace}');
			expect(after(view)).toBe('- [ ] Milk\n  - [ ] Oat|Soy');
			undo(view);
			undo(view);
			undo(view);
			await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
			expect(after(view)).toBe('- [ ] |Soy\n- [ ] Milk\n  - [ ] Oat');
			undo(view);
			undo(view);
			expect(view.state.doc.toString()).toBe(
				'- [ ] Milk\n  - [ ] Oat\n  - [ ] Soy'
			);
			expect(view.hasFocus).toBe(true);
			// In plain text, Tab goes on to what is next on the page.
			view.dispatch({ changes: { from: 0, to: view.state.doc.length } });
			await userEvent.keyboard('Text{Tab}');
			expect(document.activeElement).toBe(button);
		});

		it('makes todos of [] and a space, and on Ctrl+Shift+9, which ticks them too', async () => {
			const view = await typing();
			await userEvent.keyboard('[[] Milk');
			expect(after(view)).toBe('- [ ] Milk|');
			await userEvent.keyboard('{Control>}{Shift>}9{/Shift}{/Control}');
			expect(after(view)).toBe('- [x] Milk|');
			await userEvent.keyboard(
				'{Enter}{Enter}Plain{Control>}{Shift>}9{/Shift}{/Control}'
			);
			expect(after(view)).toBe('- [x] Milk\n\n- [ ] Plain|');
		});

		it('makes items of pasted lines, but not on Ctrl+Shift+V', async () => {
			const view = await typing();
			const paste = () => {
				const clipboardData = new DataTransfer();
				clipboardData.setData('text/plain', 'Milk\r\nBread');
				view.contentDOM.dispatchEvent(
					new ClipboardEvent('paste', {
						clipboardData,
						bubbles: true,
						cancelable: true
					})
				);
			};
			await userEvent.keyboard('[[] ');
			paste();
			expect(after(view)).toBe('- [ ] Milk\n- [ ] Bread|');
			undo(view);
			expect(after(view)).toBe('- [ ] |');
			view.contentDOM.dispatchEvent(
				new KeyboardEvent('keydown', {
					code: 'KeyV',
					key: 'V',
					ctrlKey: true,
					shiftKey: true,
					bubbles: true
				})
			);
			paste();
			expect(after(view)).toBe('- [ ] Milk\nBread|');
		});

		it('lists the files beside after /embed, narrowed by what is typed, a pick writing the link', async () => {
			let listed = 0;
			const view = await typing(undefined, () => {
				listed++;
				return Promise.resolve([
					'timings.csv',
					'data/orders.json',
					'data/raw/2026 timings.csv'
				]);
			});
			await pick('/embed tim', [
				'timings.csv',
				'data/raw/2026 timings.csv',
				'File shown in place'
			]);
			expect(after(view)).toBe('[timings](timings.csv "embed")|');
			// The folder was read once for the field, however much was typed.
			expect(listed).toBe(1);
		});

		it('Esc closes the list, not the field; a slash inside a line lists nothing', async () => {
			let closed = 0;
			const view = await typing(() => closed++);
			await userEvent.keyboard('/');
			await expect.poll(options).toHaveLength(9);
			await userEvent.keyboard('{Escape}');
			await expect.poll(options).toEqual([]);
			expect(closed).toBe(0);
			expect(view.state.doc.toString()).toBe('/');

			await userEvent.keyboard('{Backspace}and/or');
			await new Promise((r) => setTimeout(r, 300));
			expect(options()).toEqual([]);
		});
	});

	it('leave code as it is: markup in it is written, not drawn', () => {
		const block = '```sql\nFROM shelf\n```';
		expect(run(block, [7, 11], 2).text).toBe(block);
		expect(run('use `zone` here', [5, 9], 1).text).toBe('use `zone` here');
		const view = open(block);
		view.dispatch({ selection: EditorSelection.range(7, 11) });
		linkify(view);
		expect(view.state.doc.toString()).toBe(block);
	});

	it('tell bold from italic among three stars', () => {
		expect(run('**big**', [2, 5], 1).text).toBe('***big***');
		expect(run('***big***', [3, 6], 1).text).toBe('**big**');
		expect(run('***big***', [3, 6], 2).text).toBe('*big*');
		expect(run('*big*', [1, 4], 2).text).toBe('***big***');
	});
});
