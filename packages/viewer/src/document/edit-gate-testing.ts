// Walks over everything a page shows and clicks, right-clicks and presses keys on it, for one question: does
// the host hear of a change? With Edit off it mustn't, whatever control is added later. With it on the
// same walk has to make some by each way in, or it proves nothing.
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { EditorView } from '@codemirror/view';
import '../render/layout.css';
import type { ViewerDoc } from '../types';
import { rightClick, settled } from '../render/table-testing';
import { editing } from './value-edits-testing';

const MD = `---
title: Stock
status: open
---
# Stock

Counted **today**, see [the list](#stock).

- [ ] Milk
- [x] Bread
  - [ ] Rye

| Sku | Price |
| --- | --- |
| A-1 | 10 |
| B-2 | 20 |

\`\`\`json #setup
{"host": "local", "on": true, "tags": ["new", "big"], "server": {"port": 80}}
\`\`\`

\`\`\`csv #sales
month,total
Jan,10
Feb,20
\`\`\`
`;
const NOTE = 'Leave it with the porter, not at the door. '.repeat(10).trim();
const ITEMS = JSON.stringify([
	{ id: 1, name: 'Chair', sold: true, note: NOTE, size: { w: 10 } },
	{ id: 2, name: 'Table', sold: false, note: 'Oak', size: { w: 20 } }
]);

/** Lists the pages walked over: between them every kind of value and control that can change the document. */
const PAGES = {
	'a markdown file': [MD, 'stock.md'],
	'a table': [ITEMS, 'items.json'],
	'a CSV file': ['sku,price\nA-1,10\nB-2,20\n', 'stock.csv'],
	cards: [ITEMS, 'items.json', { $: { cards: true } }],
	'an object': [
		'{"name": "Ann", "paid": false, "tags": ["some words that are longer than a chip takes", "x"], "home": {"city": "Brno"}}',
		'person.json'
	]
} satisfies Record<string, [text: string, name: string, options?: object]>;

/** Selects what the walk goes over: whatever shows a value or takes a click. */
const PLACES =
	'.au-td, th, .au-value, .au-item, .detail-value, .au-prose-editable, .front, h1, p, li, input, button, summary, table';
/** Matches a control that hands the reader a file or fills the clipboard: neither changes the document. */
const TAKES_OUT = /download|copy|export|print|png|svg/i;

const isShown = (el: Element) => el.getClientRects().length > 0;
const places = (target: Element) =>
	[...target.querySelectorAll<HTMLElement>(PLACES)].filter(
		(el) =>
			isShown(el)
			&& !TAKES_OUT.test(`${el.ariaLabel ?? ''} ${el.textContent ?? ''}`)
	);
const items = () =>
	[
		...document.querySelectorAll<HTMLElement>('[role=menu] [role^=menuitem]')
	].filter(
		(el) => !TAKES_OUT.test(`${el.ariaLabel ?? ''} ${el.textContent ?? ''}`)
	);

const mouse = (el: Element, type: string, detail: number) => {
	const r = el.getBoundingClientRect();
	el.dispatchEvent(
		new MouseEvent(type, {
			bubbles: true,
			cancelable: true,
			composed: true,
			detail,
			clientX: r.left + 3,
			clientY: r.top + 3
		})
	);
};
const press = (el: Element, key: string, ctrl = false) =>
	el.dispatchEvent(
		new KeyboardEvent('keydown', {
			key,
			ctrlKey: ctrl,
			bubbles: true,
			cancelable: true,
			composed: true
		})
	);
const click = (el: Element, times: 1 | 2) => {
	for (let detail = 1; detail <= times; detail++)
		for (const type of ['mousedown', 'mouseup', 'click'])
			mouse(el, type, detail);
	if (times === 2) mouse(el, 'dblclick', 2);
};

/**
 * Waits until the page has drawn what an event did, without waiting for a frame: thousands of steps would take a
 * minute. What a step does only later counts in one after it, or at the end of its way, which waits for frames.
 */
const drawn = () => {
	flushSync();
	return new Promise<void>((done) => {
		const { port1, port2 } = new MessageChannel();
		port1.onmessage = () => {
			port1.close();
			flushSync();
			done();
		};
		port2.postMessage(0);
	});
};

/** Polls often: a walk opens its page dozens of times. */
const soon = <T>(get: () => T) => expect.poll(get, { interval: 4 });

/** Types into whatever field is open and writes it, as a reader would go on. */
async function typeIn(target: Element) {
	const input = target.querySelector<HTMLInputElement>('.rename .field');
	if (input) {
		input.value = `${input.value}7`;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		press(input, 'Enter');
	}
	const editor = target.querySelector<HTMLElement>(
		'.au-prose-field .cm-editor'
	);
	const view = editor && EditorView.findFromDOM(editor);
	if (view) {
		view.dispatch({ changes: { from: view.state.doc.length, insert: ' 7' } });
		press(view.contentDOM, 'Enter', true);
	}
	const name = target.querySelector<HTMLInputElement>(
		'.quiet-field input:focus'
	);
	if (name) {
		name.value = 'other';
		name.dispatchEvent(new Event('input', { bubbles: true }));
		name.blur();
	}
	if (input || view || name) await settled();
	return !!(input ?? view ?? name);
}

/**
 * Walks over a page, and gives how many changes each way in made; `fields` counts those that opened a field.
 * With Edit on, it goes only as far as proves that a click changes something, and an item of the `menus`.
 */
async function walk(page: keyof typeof PAGES, on: boolean, menus = false) {
	const [text, name, auiOptions = {}]: [string, string, object?] = PAGES[page];
	const made: Record<string, number> = { fields: 0 };
	/** Opens the page with a change already made on it, there to be taken back, then sets Edit. */
	const open = async (more: Partial<ViewerDoc> = {}) => {
		const shown = editing(text, name, true, {
			auiOptions,
			...more
		} as Partial<ViewerDoc>);
		// A link would leave the page the specs run in.
		shown.target.addEventListener('click', (e) => {
			if ((e.target as Element).closest('a')) e.preventDefault();
		});
		const first = () =>
			['.detail-value', '.au-prose-editable', '.au-table .au-td', '.au-value']
				.map((css) => shown.target.querySelector(css))
				.find((el) => el);
		await soon(first).toBeTruthy();
		click(first()!, 1);
		await soon(() => typeIn(shown.target)).toBe(true);
		await soon(() => shown.changes.length).toBe(1);
		await settled();
		if (!on) shown.viewer.update({ editing: false });
		await settled();
		return shown;
	};
	const count = async (
		way: string,
		shown: Awaited<ReturnType<typeof open>>,
		act: () => void
	) => {
		const before = shown.changes.length;
		act();
		// With Edit on, a step has to show what it opened before the next.
		await (on ? settled() : drawn());
		if (await typeIn(shown.target)) made.fields++;
		made[way] = (made[way] ?? 0) + shown.changes.length - before;
	};
	/** Tells whether a way in is proven: with Edit on, one change is enough, and only what the spec asks for. */
	const proven = (way: string) =>
		on && (!!made[way] || (way !== 'click' && !(way === 'menu' && menus)));

	const ways: [string, (el: HTMLElement) => void][] = [
		['click', (el) => click(el, 1)],
		['double-click', (el) => click(el, 2)],
		...['F2', 'Enter', 'Delete', ' '].map((key): [string, () => void] => [
			key,
			() => {
				const at = document.activeElement ?? document.body;
				press(at, key);
			}
		])
	];
	for (const [way, act] of ways) {
		if (proven(way)) continue;
		let shown = await open();
		const total = places(shown.target).length;
		for (let i = 0; i < total && !proven(way); i++) {
			// What an earlier step opened or hid moves the rest: each is found again.
			const el = places(shown.target).at(i);
			if (!el) break;
			el.focus();
			await count(way, shown, () => act(el));
			for (const m of document.querySelectorAll('[role=menu]'))
				press(m, 'Escape');
			// A button may show the page another way, and hide what the rest of the walk is for.
			if (way === 'click' && el.matches('button, th')) {
				await shown.viewer.destroy();
				shown = await open();
			}
		}
		// What came late.
		await count(way, shown, () => {});
		await settled();
		await count(way, shown, () => {});
		await shown.viewer.destroy();
	}
	const shown = await open();
	(document.activeElement as HTMLElement | null)?.blur();
	for (const key of ['z', 'y'])
		await count(`Ctrl+${key}`, shown, () => press(document.body, key, true));

	// Each item of each kind of place's menu, on a page of its own: most change what shows.
	const kinds = ['.au-td', 'th', '.au-value', '.au-item', 'li', 'p'];
	for (const kind of kinds)
		for (let i = 0, total = 1; i < total && !proven('menu'); i++) {
			// Where the view can be saved, the menus have the most in them: the settings of a column or a field.
			const shown = await open({ saveView: () => {} });
			const place = shown.target.querySelector(kind);
			if (!place) break;
			rightClick(place);
			await settled();
			total = items().length;
			const item = items().at(i);
			if (item) await count('menu', shown, () => item.click());
			await shown.viewer.destroy();
			for (const m of document.querySelectorAll('[role=menu], dialog'))
				m.remove();
		}
	return made;
}

/** Describes the walk over each of `pages`; the specs share them out, as one file runs on one page. */
export function describeEditGate(pages: readonly (keyof typeof PAGES)[]) {
	describe.each(pages)('%s', { timeout: 60_000 }, (page) => {
		it('isn’t changed by anything on it with Edit off, and opens no field', async () => {
			const made = await walk(page, false);
			expect(Object.values(made).filter(Boolean), JSON.stringify(made)).toEqual(
				[]
			);
		});

		it('is changed by the same walk with Edit on', async () => {
			const made = await walk(page, true, page === 'a CSV file');
			expect(made.click, JSON.stringify(made)).toBeGreaterThan(0);
			for (const way of ['Ctrl+z', 'Ctrl+y'])
				expect(made[way], JSON.stringify(made)).toBe(1);
			if (page === 'a CSV file')
				expect(made.menu, JSON.stringify(made)).toBeGreaterThan(0);
		});
	});
}
