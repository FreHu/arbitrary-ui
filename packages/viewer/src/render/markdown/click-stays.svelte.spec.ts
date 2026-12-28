// Going on from one open block of a markdown file to another leaves what was clicked under the pointer, though the
// block left gets taller or shorter as it closes, and the page is scrolled to its end.
import { EditorView } from '@codemirror/view';
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { editing } from '../../document/value-edits-testing';
import '../layout.css';

beforeAll(() => import('./live-markdown'));

const WORDS = 'Words that go on and on for a while. '.repeat(12).trim();
const lines = (name: string) =>
	Array.from({ length: 8 }, (_, i) => `${name} ${i} ${WORDS}`).join('\n\n');
/** Holds a paragraph that is some lines taller while the cursor is in it: its links' addresses show. */
const FIRST = `First ${'[link](https://example.com/a/long/address/that/wraps) '.repeat(8)}`;
const KINDS = {
	list: '- Milk\n- Target **bold**\n- Soap',
	paragraph: `Target ${WORDS}`,
	heading: '## Target',
	code: '```js\nlet a = 1;\nlet Target = 2;\n```',
	table: '| a | b |\n| - | - |\n| Target | 2 |\n| x | 3 |',
	'list taller than the window': Array.from({ length: 60 }, (_, i) =>
		i === 3 ? '- Target' : `- item ${i}`
	).join('\n')
};

/** Finds a word on the page, not in what is hidden behind an open field. */
function find(word: string) {
	const texts = document.createTreeWalker(
		document.querySelector('.au-markdown-doc')!,
		NodeFilter.SHOW_TEXT
	);
	for (let n = texts.nextNode(); n; n = texts.nextNode()) {
		const at = n.nodeValue!.indexOf(word);
		if (at < 0) continue;
		const r = document.createRange();
		r.setStart(n, at);
		r.setEnd(n, at + word.length);
		const rect = r.getBoundingClientRect();
		if (rect.width) return { el: n.parentElement!, rect };
	}
	throw new Error(`${word} isn't on the page`);
}
const top = (word: string) => find(word).rect.top;

/** Clicks the middle of a word, with the mouse, where it is on the screen. */
async function click(word: string) {
	const { el, rect } = find(word);
	// Out of sight, Playwright would scroll to it.
	const seen = el.closest('.au-root')!.parentElement!.getBoundingClientRect();
	expect(rect.top).toBeGreaterThan(seen.top);
	expect(rect.bottom).toBeLessThan(seen.bottom);
	const box = el.getBoundingClientRect();
	await userEvent.click(page.elementLocator(el), {
		position: {
			x: rect.left + rect.width / 2 - box.left,
			y: rect.top + rect.height / 2 - box.top
		}
	});
}

const fields = () => [
	...document.querySelectorAll<HTMLElement>('.au-prose-field .cm-editor')
];
const settled = async (ms = 0) => {
	await new Promise((done) => setTimeout(done, ms));
	for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
};
/** Gives the text of the one open field, the cursor in it as `|`. */
function cursorIn() {
	expect(fields()).toHaveLength(1);
	const view = EditorView.findFromDOM(fields()[0])!;
	expect(view.hasFocus).toBe(true);
	const { head } = view.state.selection.main;
	return `${view.state.sliceDoc(0, head)}|${view.state.sliceDoc(head)}`;
}

/** Clicks Target, and says it is where it was once the page has settled, `ms` later. */
async function staysAsClicked(ms = 0) {
	const was = top('Target');
	await click('Target');
	await settled(ms);
	expect(Math.abs(top('Target') - was)).toBeLessThanOrEqual(2);
}

/** Shows a file in a window 600px high, `word` 150px from its top, or as near to that as its end allows. */
async function shown(text: string, word: string, late?: number) {
	await page.viewport(1000, 800);
	const made = editing(text, 'shop.md', true, {}, late);
	await expect
		.poll(() => document.querySelector('.au-prose-editable'))
		.toBeTruthy();
	await document.fonts.ready;
	const { target } = made;
	Object.assign(target.style, { height: '600px', overflow: 'auto' });
	target.scrollTop += top(word) - target.getBoundingClientRect().top - 150;
	await settled();
	return made;
}

const doc = (block: string, after: boolean) =>
	`# Shop\n\n${lines('Lead')}\n\n${FIRST}\n\n${block}\n${after ? `\n${lines('Tail')}\n` : ''}`;

describe.each([
	['with text after it', true],
	['last on a page scrolled to its end', false]
])('a click from an open paragraph into the next block, %s', (_, after) => {
	it.each(Object.entries(KINDS))(
		'leaves a %s in place',
		async (kind, block) => {
			const { target } = await shown(doc(block, after), 'First');
			await click('First');
			await settled();
			if (!after && kind !== 'list taller than the window')
				target.scrollTop = target.scrollHeight;
			await settled();
			await staysAsClicked();
			if (kind === 'table') expect(fields()).toHaveLength(0);
			else expect(cursorIn()).toMatch(/T\w*\|\w*t/);
		}
	);
});

describe.each([
	['a host that saves at once', undefined],
	['a host that takes a while', 120]
])('a click out of a paragraph with something typed, %s', (_, late) => {
	it.each(['list', 'table'] as const)('leaves a %s in place', async (kind) => {
		const { host } = await shown(doc(KINDS[kind], true), 'First', late);
		await click('First');
		await settled();
		await userEvent.keyboard('{Control>}{End}{/Control} typed');
		await settled();
		await staysAsClicked(3 * (late ?? 0));
		expect(host.text).toContain(' typed\n');
		if (kind === 'list') expect(cursorIn()).toMatch(/T\w*\|\w*t/);
	});
});

it('a click into a higher block leaves it in place, though the page under it gets shorter', async () => {
	const { target } = await shown(
		`# Shop\n\n${lines('Lead')}\n\n- Milk\n- Target\n\n${FIRST}\n`,
		'First'
	);
	await click('First');
	await settled();
	target.scrollTop = target.scrollHeight;
	await settled();
	await staysAsClicked();
	expect(cursorIn()).toMatch(/T\w*\|\w*t/);

	// The room that took goes once it is out of sight.
	const article = document.querySelector<HTMLElement>('.au-markdown-doc')!;
	expect(article.style.paddingBlockEnd).not.toBe('');
	target.scrollTop -= 300;
	await expect.poll(() => article.style.paddingBlockEnd).toBe('');
});

it('a click on the front matter of a page scrolled to its end leaves the page where it is', async () => {
	const { target } = await shown(
		`---\ntitle: Shop\nowner: Ann\nnote: Target\n---\n\n${lines('Lead')}\n`,
		'Target'
	);
	target.style.height = `${target.scrollHeight - 40}px`;
	target.scrollTop = target.scrollHeight;
	await settled();
	const { scrollTop } = target;
	expect(scrollTop).toBeGreaterThan(0);
	await click('Target');
	await settled();
	expect(fields()).toHaveLength(1);
	const field = fields()[0].getBoundingClientRect();
	expect(field.bottom).toBeLessThan(top('Lead 0'));
	expect(Math.abs(target.scrollTop - scrollTop)).toBeLessThanOrEqual(2);
});

it('Esc, then Enter on the next block, leaves the page where it is', async () => {
	const { target } = await shown(doc(KINDS.list, false), 'First');
	await click('First');
	await settled();
	await userEvent.keyboard('{Escape}');
	await settled();
	target.scrollTop = target.scrollHeight;
	const list = find('Target').el.closest<HTMLElement>('.au-prose-editable')!;
	list.focus({ preventScroll: true });
	const was = top('Target');
	await userEvent.keyboard('{Enter}');
	await settled();
	expect(cursorIn()).toBe(`${KINDS.list}|`);
	expect(Math.abs(top('Target') - was)).toBeLessThanOrEqual(2);
});

it('Tab out of a block leaves what it goes to in place as the block closes', async () => {
	await shown(doc(KINDS.list, true), 'First');
	await click('First');
	await settled();
	const was = top('Target');
	await userEvent.keyboard('{Tab}');
	await settled();
	expect(fields()).toHaveLength(0);
	expect(Math.abs(top('Target') - was)).toBeLessThanOrEqual(2);
});
