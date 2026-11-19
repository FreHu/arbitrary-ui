import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import BrandLine from './BrandLine.svelte';
import DisplaySettingsMenu from './DisplaySettingsMenu.svelte';
import Outline from './Outline.svelte';
import Preview from './Preview.svelte';
import { DisplaySettings } from '../settings.svelte';
import { builtInTheme } from '../themes/index';
import './layout.css';

/*
 * Everything in a line of text centres on the middle of that text's capitals: a field's icon, a
 * yes/no mark, a chip. Measured from the font itself, so it holds in every font a theme or the
 * reader picks and at every size.
 */

const order = {
	orderId: 'ORD-5000',
	name: 'Ann Novak',
	paid: true,
	status: 'delivered',
	quantity: 3,
	schema: { $ref: '#/definitions/Order' },
	tags: ['gift', 'express'],
	notes: null
};

/** Holds how far apart two things may be: layout positions are fractional, so this is rounding, not a nudge. */
const TOLERANCE = 0.2;

/** Returns the y of an element's first line's baseline. */
function baselineOf(el: Element): number {
	const probe = document.createElement('span');
	probe.style.cssText = 'display:inline-block;width:0;height:0';
	el.prepend(probe);
	const y = probe.getBoundingClientRect().bottom;
	probe.remove();
	return y;
}

const canvas = document.createElement('canvas').getContext('2d')!;

/** Returns the y of the middle of `el`'s capitals, from its font's own cap height. */
function capMiddle(el: Element): number {
	const cs = getComputedStyle(el);
	canvas.font = `${cs.fontWeight} 1000px ${cs.fontFamily}`;
	const cap =
		(canvas.measureText('H').actualBoundingBoxAscent * parseFloat(cs.fontSize))
		/ 1000;
	return baselineOf(el) - cap / 2;
}

const middle = (el: Element) => {
	const r = el.getBoundingClientRect();
	return (r.top + r.bottom) / 2;
};

/** Measures, per field, how far each mark's centre is from the label's capitals' middle. */
function offsets() {
	return [...document.querySelectorAll('.au-field')].flatMap((field) => {
		const line = capMiddle(field.querySelector('.au-label')!);
		const marks = field.querySelectorAll(
			'.au-kind, .au-bool, .au-chip, .badge'
		);
		return [...marks].map((m) => ({
			field: field.getAttribute('data-key'),
			mark: m.classList[0],
			off: Math.abs(middle(m) - line)
		}));
	});
}

const heights = () =>
	new Set(
		[...document.querySelectorAll('.au-field')].map(
			(f) => Math.round(f.getBoundingClientRect().height * 10) / 10
		)
	);

afterEach(() => {
	document.documentElement.style.fontSize = '';
	delete document.documentElement.dataset.fonts;
	delete document.documentElement.dataset.textSize;
});

const CASES: {
	name: string;
	theme?: string;
	rootPx?: number;
	fonts?: string;
	textSize?: string;
}[] = [
	{ name: 'the default look' },
	{ name: 'the reader’s system fonts', fonts: 'system' },
	{ name: 'Paper’s serif', theme: 'paper' },
	{ name: 'Terminal’s monospace', theme: 'terminal' },
	{ name: 'a smaller page font', rootPx: 12 },
	{ name: 'a larger page font', rootPx: 20 },
	{ name: 'the largest text size', textSize: 'larger' }
];

describe('a field list lines up', () => {
	for (const c of CASES) {
		it(`in ${c.name}: icons, marks and chips on the capitals, every row as tall`, async () => {
			await page.viewport(1400, 1000);
			if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
			if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
			if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
			await render(Preview, {
				value: order,
				theme: c.theme ? builtInTheme(c.theme)!.css : undefined
			});
			await expect.poll(() => document.querySelector('.badge')).toBeTruthy();
			await document.fonts.ready;
			const off = offsets();
			expect(off.length).toBeGreaterThan(10);
			expect(off.filter((o) => o.off > TOLERANCE)).toEqual([]);
			expect(heights().size).toBe(1);
			// The largest text size takes the 14px label to 17.5px.
			if (c.textSize)
				expect(
					getComputedStyle(document.querySelector('.au-label')!).fontSize
				).toBe('17.5px');
		});
	}
});

/** Measures how far each of `marks` is from the middle of `text`'s capitals, past the tolerance. */
const offLine = (text: Element, marks: Iterable<Element>) => {
	const line = capMiddle(text);
	return [...marks]
		.map((m) => ({
			beside: text.textContent?.trim().slice(0, 12),
			mark: m.getAttribute('class'),
			off: Math.round(Math.abs(middle(m) - line) * 100) / 100
		}))
		.filter((o) => o.off > TOLERANCE);
};

describe('a table lines up', () => {
	const rows = [
		order,
		{
			...order,
			paid: false,
			status: 'returned'
		}
	];
	for (const c of CASES) {
		it(`in ${c.name}: the headings' icons on their capitals, each row's marks and chips on its text's`, async () => {
			await page.viewport(1400, 1000);
			if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
			if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
			if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
			await render(Preview, {
				value: rows,
				theme: c.theme ? builtInTheme(c.theme)!.css : undefined
			});
			await expect
				.poll(() => document.querySelector('.au-th-sort'))
				.toBeTruthy();
			await document.fonts.ready;
			// Sorted by its name: that heading shows its arrow.
			await page.getByRole('button', { name: 'Name' }).click();
			await expect
				.poll(() => document.querySelector('.sort-arrow'))
				.toBeTruthy();
			const heads = [...document.querySelectorAll('th.au-th')];
			const off = heads.flatMap((th) =>
				offLine(th.querySelector('.au-th-sort')!, th.querySelectorAll('svg'))
			);
			const body = [...document.querySelectorAll('tr.au-row')];
			expect(body.length).toBe(2);
			for (const tr of body) {
				const name =
					tr.querySelector('td[data-key="name"]')
					?? [...tr.querySelectorAll('td')].find((td) =>
						td.textContent?.includes('Ann')
					)!;
				off.push(...offLine(name, tr.querySelectorAll('.au-bool, .au-chip')));
			}
			expect(heads.length).toBeGreaterThan(5);
			expect(off).toEqual([]);
		});
	}
});

describe('a task list lines up', () => {
	for (const c of CASES) {
		it(`in ${c.name}: each checkbox on its item's capitals`, async () => {
			if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
			if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
			if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
			await render(Preview, {
				value: parseMarkdown('- [x] Packed\n- [ ] Shipped\n'),
				theme: c.theme ? builtInTheme(c.theme)!.css : undefined
			});
			await expect.poll(() => document.querySelector('li input')).toBeTruthy();
			await document.fonts.ready;
			const items = [...document.querySelectorAll('.au-markdown li')];
			expect(items.length).toBe(2);
			const off = items.flatMap((li) =>
				offLine(li, li.querySelectorAll('input'))
			);
			expect(off).toEqual([]);
		});
	}
});

describe('the display settings line up', () => {
	for (const c of CASES.filter((c) => !c.theme)) {
		it(`in ${c.name}: each checkbox on its label's first line, however many it takes`, async () => {
			if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
			if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
			if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
			await render(DisplaySettingsMenu, {
				settings: new DisplaySettings(),
				savesView: true
			});
			await page.getByRole('button').first().click();
			await expect.element(page.getByRole('dialog')).toBeVisible();
			await document.fonts.ready;
			const labels = [...document.querySelectorAll('.check-label')];
			expect(labels.length).toBe(2);
			const off = labels.flatMap((l) =>
				offLine(l, l.querySelectorAll('.checkbox'))
			);
			expect(off).toEqual([]);
		});
	}
});

describe('the outline and the contents line up', () => {
	const long = [
		'# Notes',
		...Array.from({ length: 4 }, (_, i) =>
			[`## Part ${i + 1}`, 'Words. '.repeat(80)].join('\n\n')
		)
	].join('\n\n');
	for (const c of CASES.filter((c) => !c.theme)) {
		it(`in ${c.name}: each chevron on its line's capitals, turned while open`, async () => {
			await page.viewport(1400, 1000);
			if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
			if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
			if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
			const outline = await render(Outline, {
				value: { customer: { city: 'Brno', tags: ['a', 'b'] }, id: 7 }
			});
			await expect.poll(() => document.querySelector('.opener')).toBeTruthy();
			await document.fonts.ready;
			const openers = [...document.querySelectorAll('.opener')];
			expect(openers.length).toBeGreaterThan(1);
			const off = openers.flatMap((o) => offLine(o, o.querySelectorAll('svg')));
			const turned = openers.map(
				(o) => getComputedStyle(o.querySelector('svg')!).rotate
			);
			expect(turned).toContain('90deg');
			await outline.unmount();
			await render(Preview, { value: parseMarkdown(long) });
			await expect
				.poll(() => document.querySelector('.au-contents'))
				.toBeTruthy();
			const toggle = document.querySelector('.au-contents .toggle')!;
			off.push(...offLine(toggle, toggle.querySelectorAll('svg')));
			expect(off).toEqual([]);
		});
	}
});

describe('what opens lines up', () => {
	const doc = {
		customer: { city: 'Brno', address: { street: 'Main 1' } },
		orders: [
			{ id: 1, lines: { pen: 2, ink: 1 } },
			{ id: 2, lines: { pen: 1, ink: 3 } }
		]
	};
	for (const c of CASES) {
		it(`in ${c.name}: a section's chevron and a cell's opener on their text's capitals`, async () => {
			await page.viewport(1400, 1000);
			if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
			if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
			if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
			await render(Preview, {
				value: doc,
				theme: c.theme ? builtInTheme(c.theme)!.css : undefined
			});
			await expect
				.poll(() => document.querySelector('.au-expand'))
				.toBeTruthy();
			await document.fonts.ready;
			const titles = [...document.querySelectorAll('.au-section-title')];
			const openers = [...document.querySelectorAll('.au-expand')];
			expect(titles.length).toBeGreaterThan(1);
			expect(openers.length).toBe(2);
			const off = [...titles, ...openers].flatMap((el) =>
				offLine(el, el.querySelectorAll(':scope > svg'))
			);
			expect(off).toEqual([]);
		});
	}
});

describe('the line under the document lines up', () => {
	for (const c of CASES.filter((c) => !c.theme)) {
		it(`in ${c.name}: the logo on its text's capitals`, async () => {
			if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
			if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
			if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
			await render(BrandLine, {});
			await document.fonts.ready;
			const line = document.querySelector('.au-brand a')!;
			expect(offLine(line, line.querySelectorAll('.logo'))).toEqual([]);
		});
	}
});
