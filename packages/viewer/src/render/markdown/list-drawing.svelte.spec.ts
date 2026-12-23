// A list looks the same open for editing as on the page: nothing moves as the field opens.
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { editing } from '../../document/value-edits-testing';
import '../layout.css';

beforeAll(() => import('./live-markdown'));

const LONG = 'long '.repeat(60).trim();
const LISTS: Record<string, string> = {
	tasks: '- [ ] Milk\n- [x] Bread\n- [ ] Soap',
	'tasks four spaces deep':
		'- [ ] Milk\n    - [ ] Rye\n        - [ ] Oat\n    - [ ] Malt\n- [ ] Soap',
	bullets: '- Milk\n- Bread\n  - Rye\n  - Oat\n- Soap',
	numbers: '1. Milk\n2. Bread\n   1. Rye\n3. Soap',
	'bullets among tasks': '- [ ] Milk\n- Bread\n  - Rye\n- [ ] Soap',
	'tasks among bullets': '- Milk\n  - [ ] Rye\n- Soap',
	'blank lines between': '- [ ] Milk\n\n- [ ] Bread\n\n- [ ] Soap',
	'blank lines between bullets': '- Milk\n\n- Bread\n\n- Soap'
};

/** Finds where each word starts on the screen. */
function words(root: Element) {
	const at: Record<string, [number, number]> = {};
	const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let n = texts.nextNode(); n; n = texts.nextNode())
		for (const m of n.nodeValue!.matchAll(/\p{L}{3,}/gu)) {
			const r = document.createRange();
			r.setStart(n, m.index);
			r.setEnd(n, m.index + 1);
			const { x, y } = r.getBoundingClientRect();
			let name = m[0];
			while (at[name]) name += '+';
			at[name] = [x, y];
		}
	const boxes = root.querySelectorAll(
		'li:not([hidden] *) > input, li:not([hidden] *) > p > input, .cm-lp-task'
	);
	for (const [i, box] of boxes.entries()) {
		const { x, y } = box.getBoundingClientRect();
		at[`box ${i}`] = [x, y];
	}
	return at;
}
const field = () => document.querySelector('.au-prose-field .cm-content');

async function opened(list: string) {
	editing(`# Shop\n\n${list}\n\nEnd.\n`, 'shop.md');
	await expect
		.poll(() => document.querySelector('.au-list-tools'))
		.toBeTruthy();
	await document.fonts.ready;
	const text = document.querySelector('.au-markdown')!;
	const before = words(text);
	// On its first word: the middle of an item with sub-items is between two lines, which ones the font decides.
	const li = text.querySelector('li')!;
	const [[x, y]] = Object.values(words(li));
	const box = li.getBoundingClientRect();
	await page
		.elementLocator(li)
		.click({ position: { x: x - box.x + 4, y: y - box.y + 8 } });
	await expect.poll(field).toBeTruthy();
	return { before, after: words(text) };
}

describe('nothing moves as a list opens', () => {
	it.each(Object.keys(LISTS))('%s', async (name) => {
		const { before, after } = await opened(LISTS[name]);
		const moved = Object.entries(before).flatMap(([word, [x, y]]) => {
			const [toX, toY] = after[word] ?? [NaN, NaN];
			const [right, down] = [toX - x, toY - y];
			return Math.abs(right) <= 1 && Math.abs(down) <= 1
				? []
				: [`${word}: ${right.toFixed(1)} right, ${down.toFixed(1)} down`];
		});
		expect(moved).toEqual([]);
	});

	it('the item clicked in a long list, though the page scrolls', async () => {
		const items = Array.from(
			{ length: 60 },
			(_, i) => `- [ ] item ${i}${i % 4 ? '' : `\n    - [ ] sub ${LONG}`}`
		);
		const { target } = editing(
			`# Long\n\n${items.join('\n')}\n\nEnd.\n`,
			'shop.md'
		);
		Object.assign(target.style, { height: '600px', overflow: 'auto' });
		await expect
			.poll(() => document.querySelector('.au-list-tools'))
			.toBeTruthy();
		const row = [...document.querySelectorAll('.au-markdown li')].find((li) =>
			/^item 41/.test(li.textContent ?? '')
		)!;
		row.scrollIntoView({ block: 'center' });
		const top = row.getBoundingClientRect().top;
		await page.elementLocator(row).click();
		await expect.poll(field).toBeTruthy();
		await new Promise((r) => setTimeout(r, 200));
		const line = [...document.querySelectorAll('.cm-line')].find(
			(l) => l.textContent === 'item 41'
		)!;
		expect(Math.abs(line.getBoundingClientRect().top - top)).toBeLessThan(5);
	});

	it('a line that wraps goes on under its text, open and not', async () => {
		const { before, after } = await opened(`- [ ] ${LONG}\n- [ ] Soap`);
		for (const at of [before, after]) {
			const all = Object.entries(at).filter(([word]) => /^long/.test(word));
			const [[, [left, top]]] = all;
			const second = all.find(([, [, y]]) => y > top + 5)!;
			expect(Math.abs(second[1][0] - left)).toBeLessThanOrEqual(1);
		}
		expect(Math.abs(before.Soap[1] - after.Soap[1])).toBeLessThanOrEqual(1);
	});

	it('the arrows go from text to text over the marks', async () => {
		await opened(LISTS.bullets);
		const line = () => {
			const s = getSelection()!;
			return (s.focusNode as Node).parentElement?.closest('.cm-line')
				?.textContent;
		};
		await userEvent.keyboard('{Control>}{Home}{/Control}{Home}');
		await userEvent.keyboard('{ArrowDown}');
		expect(line()).toBe('Bread');
		await userEvent.keyboard('{ArrowDown}');
		expect(line()).toBe('Rye');
	});
});
