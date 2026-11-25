import { describe, expect, it } from 'vitest';
import { show, showMarkdown } from './table-testing';

/*
 * Text written right to left (Arabic, Hebrew, Persian, Urdu …) runs in its own direction whatever the
 * page's: its words, and the numbers and Latin among them, in the order its reader reads them, and a
 * table cell aligned to its start. Measured where the browser puts the text's first and last
 * characters: a line read right to left starts on the right.
 */

/** Returns where the first and last visible characters of `el`'s text sit, across and down. */
function ends(el: Element) {
	const nodes: Text[] = [];
	const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	while (walk.nextNode()) {
		const n = walk.currentNode as Text;
		if (n.textContent.trim()) nodes.push(n);
	}
	const at = (n: Text, i: number) => {
		const r = document.createRange();
		r.setStart(n, i);
		r.setEnd(n, i + 1);
		const box = r.getBoundingClientRect();
		return { x: box.left, y: Math.round(box.top) };
	};
	const first = nodes[0];
	const last = nodes.at(-1)!;
	return {
		first: at(first, first.textContent.search(/\S/)),
		last: at(last, last.textContent.trimEnd().length - 1)
	};
}

/** Tells whether `el`'s text reads right to left: on one line, it starts right of where it ends. */
function readsRightToLeft(el: Element) {
	const { first, last } = ends(el);
	expect(first.y, 'the text fits one line').toBe(last.y);
	return first.x > last.x;
}

/** Returns how much room `el`'s text leaves on each side of its box. */
function room(el: Element) {
	const box = el.getBoundingClientRect();
	const r = document.createRange();
	r.selectNodeContents(el);
	const text = r.getBoundingClientRect();
	return { left: text.left - box.left, right: box.right - text.right };
}

const cell = (text: string) =>
	[...document.querySelectorAll('.au-td')].find(
		(td) => td.textContent.trim() === text
	)!;

describe('text written right to left', () => {
	const rows = [
		{ id: 1, note: 'السعر 45.50 (USD)', city: 'القاهرة', amount: 45.5 },
		{ id: 2, note: '3 غرف', city: 'Brno', amount: 3 },
		{ id: 3, note: '+966 50 123 4567 هاتف', city: 'Dubai', amount: 7 },
		{ id: 4, note: 'cena 99 Kč (CZK)', city: 'تل אביב', amount: 99 }
	];

	it('reads in a table cell as its reader reads it, numbers and Latin among it in place', async () => {
		await show(rows);
		for (const text of ['السعر 45.50 (USD)', '3 غرف', '+966 50 123 4567 هاتف'])
			expect(readsRightToLeft(cell(text)), text).toBe(true);
		expect(readsRightToLeft(cell('cena 99 Kč (CZK)'))).toBe(false);
	});

	it('sits at the start of its cell, the right; text written left to right at the left, numbers at the right', async () => {
		await show(rows);
		const arabic = room(cell('القاهرة'));
		expect(arabic.right).toBeLessThan(arabic.left);
		const latin = room(cell('Brno'));
		expect(latin.left).toBeLessThan(latin.right);
		const amount = room(cell('45.5'));
		expect(amount.right).toBeLessThan(amount.left);
	});

	it('names a column, in its heading, as it names it in the data', async () => {
		await show([
			{ الحالة: 'مدفوع', id: 1 },
			{ الحالة: 'معلق', id: 2 }
		]);
		const heading = [...document.querySelectorAll('.au-th')].find((th) =>
			th.textContent.includes('الحالة')
		)!;
		expect(getComputedStyle(heading).direction).toBe('rtl');
	});

	it('puts a heading’s funnel after its sort arrows, as its text runs: in an Arabic one on their left, as far from them as in a Latin one, its button clear of them', async () => {
		await show([
			{ الحالة: 'مدفوع', status: 'paid', id: 1 },
			{ الحالة: 'معلق', status: 'pending', id: 2 }
		]);
		const parts = (name: string) => {
			const th = [...document.querySelectorAll('.au-th')].find((h) =>
				h.textContent.includes(name)
			)!;
			const box = (selector: string) =>
				th.querySelector(selector)!.getBoundingClientRect();
			return {
				arrows: box('.au-th-sort-icon'),
				funnel: box('.au-th-filter svg'),
				button: box('.au-th-filter')
			};
		};
		const latin = parts('Status');
		const latinGap = latin.funnel.left - latin.arrows.right;
		expect(latinGap).toBeGreaterThan(0);
		expect(latin.button.left).toBeGreaterThanOrEqual(latin.arrows.right);
		const arabic = parts('الحالة');
		expect(arabic.arrows.left - arabic.funnel.right).toBeCloseTo(latinGap, 0);
		// The button's room reaches into the heading's padding, not over the arrows a click sorts by.
		expect(arabic.button.right).toBeLessThanOrEqual(arabic.arrows.left);
	});

	it('reads in markdown, a paragraph and a table cell each by its own first letter', async () => {
		await showMarkdown(
			'السعر 45.50 (USD) للقطعة\n\nPrice 45.50 (USD) a piece\n\n| a |\n| - |\n| 3 غرف |\n'
		);
		const paragraphs = () => [...document.querySelectorAll('.au-markdown p')];
		await expect.poll(() => paragraphs().length).toBe(2);
		expect(readsRightToLeft(paragraphs()[0])).toBe(true);
		expect(readsRightToLeft(paragraphs()[1])).toBe(false);
		// A table at the start of its line shows as a table of the page's own.
		const td = [...document.querySelectorAll('td')].find((c) =>
			c.textContent.includes('غرف')
		)!;
		expect(readsRightToLeft(td)).toBe(true);
	});

	it('lays out an Arabic markdown file’s lists, quotes and callouts right to left, their markers and bars on the right; code stays left to right', async () => {
		await showMarkdown(
			[
				'- البند الأول',
				'- البند الثاني',
				'',
				'> اقتباس من التقرير',
				'>',
				'> ```',
				'> const x = 1;',
				'> ```',
				'',
				'> [!WARNING]',
				'> لا تحذف هذا الملف',
				'',
				'> [!NOTE]',
				'> Keep this file until the quarter ends.',
				'',
				'- first item',
				'- second item'
			].join('\n')
		);
		const lists = () => [...document.querySelectorAll('.au-markdown ul')];
		await expect.poll(() => lists().length).toBe(2);
		const style = (el: Element) => getComputedStyle(el);
		const [arabic, english] = lists();
		expect(style(arabic).direction).toBe('rtl');
		expect(style(arabic).paddingRight).not.toBe('0px');
		expect(style(arabic).paddingLeft).toBe('0px');
		expect(style(english).direction).toBe('ltr');
		const quote = document.querySelector('.au-markdown blockquote')!;
		expect(style(quote).direction).toBe('rtl');
		expect(style(quote).borderRightWidth).toBe('2px');
		expect(style(quote.querySelector('pre')!).direction).toBe('ltr');
		// Its title ("Warning") is in the reader's language: its body says which way it runs, the
		// title with it.
		const [warning, note] = document.querySelectorAll(
			'.au-markdown .au-callout'
		);
		expect(style(warning).direction).toBe('rtl');
		expect(style(warning).borderRightWidth).toBe('3px');
		expect(style(warning.querySelector('.au-callout-title')!).direction).toBe(
			'rtl'
		);
		expect(style(note).direction).toBe('ltr');
		expect(style(note.querySelector('.au-callout-title')!).direction).toBe(
			'ltr'
		);
	});
});
