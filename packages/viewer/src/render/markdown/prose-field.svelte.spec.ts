// The first field on a page starts plain, until the editor's code has loaded: what the reader did in it goes on
// in the editor. That code is held back here, so this file has the page to itself.
import { EditorView } from '@codemirror/view';
import { expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { editing } from '../../document/value-edits-testing';

const held = vi.hoisted(() => {
	let load = () => {};
	const loaded = new Promise<void>((done) => (load = done));
	return { loaded, load: () => load() };
});
vi.mock('./live-markdown', async (original) => {
	await held.loaded;
	return original();
});

it('keeps what was selected before the editor loaded, for typing to replace', async () => {
	const { host } = editing('One.\n\nTwo words.\n', 'a.md');
	const two = () =>
		[...document.querySelectorAll<HTMLElement>('.au-prose-editable')].find(
			(p) => p.textContent === 'Two words.'
		);
	await expect.poll(two).toBeTruthy();
	two()!.click();
	const plain = () =>
		document.querySelector<HTMLTextAreaElement>('.au-prose-field textarea');
	await expect.poll(plain).toBeTruthy();
	// Read out, not a tooltip: how to leave the field.
	const described = (el: Element) => [
		document.getElementById(el.getAttribute('aria-describedby')!)?.textContent,
		el.getAttribute('title')
	];
	const leave = ['Esc writes the change and closes the field.', null];
	expect(described(plain()!)).toEqual(leave);
	// From its end back to "words", as Shift+Ctrl+← selects it.
	await userEvent.keyboard('{Control>}{End}{/Control}');
	await userEvent.keyboard('{Shift>}{Control>}{ArrowLeft}{/Control}{/Shift}');
	const { selectionStart, selectionEnd, selectionDirection } = plain()!;
	expect(selectionEnd).toBeGreaterThan(selectionStart);

	held.load();
	await expect
		.poll(() => document.querySelector('.au-prose-field .cm-focused'))
		.toBeTruthy();
	expect(described(document.querySelector('.cm-content')!)).toEqual(leave);
	const { main } = EditorView.findFromDOM(
		document.querySelector<HTMLElement>('.cm-editor')!
	)!.state.selection;
	expect([main.from, main.to]).toEqual([selectionStart, selectionEnd]);
	expect(main.head).toBe(
		selectionDirection === 'backward' ? selectionStart : selectionEnd
	);
	await userEvent.keyboard('Mine{Escape}');
	const text = 'Two words.';
	await expect
		.poll(() => host.text)
		.toBe(
			`One.\n\n${text.slice(0, selectionStart)}Mine${text.slice(selectionEnd)}\n`
		);
});
