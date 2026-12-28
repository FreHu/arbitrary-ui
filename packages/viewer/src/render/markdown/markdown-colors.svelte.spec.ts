// The colors of an open field: its marks step back, and what they mark looks as it does on the page.
import { undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import HiddenText from '../HiddenText.svelte';
import { liveMarkdown } from './live-markdown';
import { LONG, showMarkdownFile } from './words-testing';
import '../layout.css';

let view: EditorView | undefined;
/** Opens a field on `text`, the cursor at its start. */
function open(text: string, code?: string) {
	view?.destroy();
	view = liveMarkdown(document.body, {
		text,
		caret: 0,
		label: 'Field',
		describedBy: '',
		code,
		names: {
			done: 'Done',
			open: 'Not done',
			language: 'Language',
			calloutKind: 'Callout kind',
			calloutTitle: (kind) => kind,
			codeBlock: 'Code block',
			table: 'Table',
			taskList: 'Task list',
			embed: 'File shown in place',
			column: String
		},
		onchange: () => {},
		onsave: () => {},
		onclose: () => {}
	});
	return view;
}
/** Lists the texts drawn with a class, a piece in several spans as one. */
const drawn = (name: string) =>
	[...document.querySelectorAll(`.cm-content .${name}`)].map(
		(e) => e.textContent
	);

beforeAll(() => {
	// Stands in for the math plugin: only that it is there counts.
	install({
		name: 'math-stand-in',
		inlineCode: { math: HiddenText }
	} as Parameters<typeof install>[0]);
});
afterAll(() => {
	view?.destroy();
	uninstall('math-stand-in');
});

describe('what steps back in an open field', () => {
	it.each<[string, string, string[], string[]?]>([
		['bold and italics', '**b** _i_ ~~s~~', ['**', '**', '_', '_', '~~', '~~']],
		['bold not closed yet', 'a **b and `c', []],
		['code', 'a `b * c` d', ['`', '`']],
		[
			'a link',
			'[a **b**](https://a.b "T")',
			['[', '**', '**](https://a.b "T")'],
			['a **b**']
		],
		['a bare address', 'at https://a.b/c now', [], ['https://a.b/c']],
		['a reference', '[a][b]', ['[', '][b]'], ['a']],
		['a definition', '[a]: b "T"', ['[a]: b "T"']],
		['brackets alone', 'a [TODO] b', []],
		['a footnote’s mark', 'a[^1]', ['[^', ']'], ['1']],
		['a footnote', '[^1]: Word', ['[^', ']:'], ['1']],
		['an escape', String.raw`a \* b`, ['\\']],
		['a tag', 'a <kbd>K</kbd>', ['<kbd>', '</kbd>']],
		['a block of HTML', '<div id="a">\nB\n</div>', ['<div id="a">', '</div>']],
		['a placeholder in brackets', 'a <url> b', []],
		['a heading', '## A', ['##']],
		['a quote', '> A', ['>']],
		['a callout', '> [!NOTE]\n> A', ['>', '[!NOTE]', '>']],
		['a table', '| a | b |\n| - | - |', ['|', '|', '|', '| - | - |']],
		['a code block', '```js\n1\n```', ['```js', '```']],
		['a formula', 'a $x_1 + y_1$ b', ['$', '$']],
		['a formula of its own', '$$\nx\n$$', ['$$', '$$']],
		['prices', 'from $5 to $10', []],
		['dollars in code', '`$a` and `$b`', ['`', '`', '`', '`']]
	])('%s', (_, text, marks, links = []) => {
		const { state, dispatch } = open(text);
		// Selected whole, every line shows its marks.
		dispatch.call(view, { selection: { anchor: 0, head: state.doc.length } });
		const lined = drawn('au-prose-mark').flatMap((t) => t.split('\n'));
		expect(lined).toEqual(marks);
		expect(drawn('au-prose-link').join('')).toBe(links.join(''));
	});

	it('bold lights up as its last mark is typed, and goes back on undo', async () => {
		const v = open('a **b*');
		v.focus();
		v.dispatch({ selection: { anchor: 6 } });
		expect(drawn('cm-lp-strong')).toEqual([]);
		await userEvent.keyboard('*');
		expect(drawn('cm-lp-strong')).toEqual(['**b**']);
		expect(drawn('au-prose-mark')).toEqual(['**', '**']);
		undo(v);
		expect(drawn('au-prose-mark')).not.toContain('**');
	});

	it('front matter is colored as its language, nothing in it read as markdown', async () => {
		open('# note\ntitle: Shop\nlist:\n  - **a**', 'yaml');
		await expect.poll(() => drawn('au-syntax-comment')).toEqual(['# note']);
		expect(drawn('au-prose-mark')).toEqual([]);
		expect(document.querySelector('.cm-content .cm-lp-h')).toBeNull();
	});

	it('code alone in its field has the field’s own tint, code in a list one of its own', () => {
		const tint = () =>
			getComputedStyle(document.querySelector('.cm-content .cm-lp-pre')!)
				.backgroundColor;
		open('```js\n1\n```');
		expect(tint()).toBe('rgba(0, 0, 0, 0)');
		open('- a\n\n  ```js\n  1\n  ```');
		expect(tint()).not.toBe('rgba(0, 0, 0, 0)');
	});

	it('an address on a line without the cursor stays in sight', () => {
		open('First.\nhttps://a.b/c');
		expect(view!.contentDOM.textContent).toContain('https://a.b/c');
	});
});

it('code and links look as on the page, and no line gets taller', async () => {
	await page.viewport(1000, 900);
	view?.destroy();
	await showMarkdownFile(`\`code\` and [link](a.md) ${LONG}\n\nTail.\n`);
	const p = () => document.querySelector<HTMLElement>('.au-prose-editable')!;
	await expect.poll(p).toBeTruthy();
	const looks = (el: Element) => {
		const s = getComputedStyle(el);
		return [
			s.color,
			s.fontFamily,
			s.fontSize,
			s.fontWeight,
			s.textDecorationColor
		];
	};
	const was = ['code', 'a'].map((tag) => looks(p().querySelector(tag)!));
	const line = parseFloat(getComputedStyle(p()).lineHeight);
	p().focus();
	await userEvent.keyboard('{Enter}');
	await expect
		.poll(() => document.querySelector('.au-prose-field .au-prose-link'))
		.toBeTruthy();
	const now = ['code', 'link'].map((k) =>
		looks(document.querySelector(`.au-prose-field .au-prose-${k}`)!)
	);
	expect(now).toEqual(was);
	const text = document.querySelector('.au-prose-field .cm-line')!;
	const lines = text.getBoundingClientRect().height / line;
	expect(Math.abs(lines - Math.round(lines))).toBeLessThan(0.02);
	// Its tint stands off the field's.
	const field = document.querySelector('.au-prose-field')!;
	expect(
		getComputedStyle(field.querySelector('.au-prose-code')!).backgroundColor
	).not.toBe(getComputedStyle(field).backgroundColor);
});
