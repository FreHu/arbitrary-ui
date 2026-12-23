// A click on a markdown file's text opens it with the cursor where the reader clicked, and the page stays put.
import { EditorView } from '@codemirror/view';
import { beforeAll, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { editing } from '../../document/value-edits-testing';
import { caretIn } from './clicked-text';
import '../layout.css';

beforeAll(() => import('./live-markdown'));

const heading = () =>
	document.querySelector('.au-markdown h1')!.getBoundingClientRect().top;

async function shown(text: string) {
	const { target } = editing(text, 'shop.md');
	await expect
		.poll(() => document.querySelector('.au-prose-editable'))
		.toBeTruthy();
	await document.fonts.ready;
	return target;
}

/** Clicks a point of the page; gives the text with the cursor as `|` once the heights have settled. */
async function clicked(x: number, y: number) {
	document.elementFromPoint(x, y)!.dispatchEvent(
		new MouseEvent('click', {
			bubbles: true,
			cancelable: true,
			clientX: x,
			clientY: y
		})
	);
	const field = () =>
		document.querySelector<HTMLElement>('.au-prose-field .cm-editor');
	await expect.poll(field).toBeTruthy();
	for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
	const { state } = EditorView.findFromDOM(field()!)!;
	const { head } = state.selection.main;
	return `${state.sliceDoc(0, head)}|${state.sliceDoc(head)}`;
}

/** Gives where each word of the list is on the screen. */
function places() {
	const list = document.querySelector('.au-markdown > ul')!;
	const texts = document.createTreeWalker(list, NodeFilter.SHOW_TEXT);
	const at: Record<string, DOMRect> = {};
	for (let n = texts.nextNode(); n; n = texts.nextNode()) {
		if (!n.nodeValue!.trim()) continue;
		const r = document.createRange();
		r.selectNodeContents(n);
		at[n.nodeValue!.trim()] = r.getBoundingClientRect();
	}
	return { at, list: list.getBoundingClientRect() };
}

describe('a click in a nested list, beside its text', () => {
	const LIST = '- Milk\n  - [ ] Rye\n- Soap';
	const before = (word: string) => LIST.replace(word, `|${word}`);
	const after = (word: string) => LIST.replace(word, `${word}|`);

	it.each(['Milk', 'Rye', 'Soap'])(
		'puts the cursor in %s, the nearest, and nothing scrolls',
		async (word) => {
			await shown(`# Shop\n\n${LIST}\n\nEnd.\n`);
			const top = heading();
			const { at, list } = places();
			const r = at[word];
			const points: [number, number, string][] = [];
			// On its line, and just above and below it, where the browser finds no text.
			for (const y of [r.top - 2, (r.top + r.bottom) / 2, r.bottom + 2])
				points.push(
					[list.left + 2, y, before(word)],
					[r.left + 1, y, before(word)],
					[r.right + 40, y, after(word)]
				);
			for (const [x, y, text] of points) {
				expect(await clicked(x, y)).toBe(text);
				expect(Math.abs(heading() - top)).toBeLessThanOrEqual(1);
				await userEvent.keyboard('{Escape}');
				await expect
					.poll(() => document.querySelector('.au-prose-field'))
					.toBeNull();
			}
		}
	);

	it('halfway between two lines, puts it in one of them', async () => {
		await shown(`# Shop\n\n${LIST}\n\nEnd.\n`);
		const top = heading();
		const { at } = places();
		const y = (at.Milk.bottom + at.Rye.top) / 2;
		expect(await clicked(at.Rye.left, y)).toMatch(
			/- \w*\|\w*k\n|\] \w*\|\w*e\n/
		);
		expect(Math.abs(heading() - top)).toBeLessThanOrEqual(1);
	});
});

it('a long paragraph that repeats itself stays where it is, its start out of sight', async () => {
	const target = await shown(
		`# Long\n\n${'so **it** goes on and on '.repeat(300)}\n\nEnd.\n`
	);
	Object.assign(target.style, { height: '600px', overflow: 'auto' });
	target.scrollTop = 500;
	const p = document.querySelector('.au-markdown p')!.getBoundingClientRect();
	const { top } = target.getBoundingClientRect();
	expect(p.top).toBeLessThan(top);
	await clicked(p.left + 100, top + 300);
	// The marks of the bold text show in the line the cursor is in, which is the whole paragraph.
	const cursor = EditorView.findFromDOM(
		document.querySelector<HTMLElement>('.au-prose-field .cm-editor')!
	)!;
	const line = cursor.coordsAtPos(cursor.state.selection.main.head)!;
	expect(Math.abs(line.top - (top + 300))).toBeLessThan(30);
});

describe('caretIn', () => {
	it.each([
		['no click in the text', 'a **b**', 'a b', undefined, 'a **b**|'],
		['after a word', 'a **bold** b', 'a bold b', 6, 'a **bold|** b'],
		['at the start', '## Tools', 'Tools', 0, '## |Tools'],
		['at a line’s start', 'one\n  two', 'one\ntwo', 4, 'one\n  |two'],
		['in a word shown twice', 'on *and* on', 'on and on', 9, 'on *and* on|']
	])('%s', (_, source, text, offset, expected) => {
		const at = caretIn(source, text, offset);
		expect(`${source.slice(0, at)}|${source.slice(at)}`).toBe(expected);
	});
});
