import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import BrandLine from './BrandLine.svelte';
import DisplaySettingsMenu from './DisplaySettingsMenu.svelte';
import Outline from './diagram/Outline.svelte';
import Preview from './Preview.svelte';
import { DisplaySettings } from '../settings.svelte';
import { builtInTheme } from '../themes/index';
import './layout.css';

/*
 * Everything in a line of text centers on the middle of that text's capitals: a field's icon, a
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

/** Measures, per field, how far each mark's center is from the label's capitals' middle. */
function offsets() {
	return [...document.querySelectorAll('.au-field')].flatMap((field) => {
		const line = capMiddle(field.querySelector('.au-label')!);
		const marks = field.querySelectorAll(
			'.au-kind, .au-boolean, .au-chip, .badge'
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
	{ name: 'Slate' },
	{ name: 'the reader’s system fonts', fonts: 'system' },
	{ name: 'Paper’s serif', theme: 'paper' },
	{ name: 'Terminal’s monospace', theme: 'terminal' },
	{ name: 'a smaller page font', rootPx: 12 },
	{ name: 'a larger page font', rootPx: 20 },
	{ name: 'the largest text size', textSize: 'larger' }
];

type Case = (typeof CASES)[number];

/** Sets the page's font size, text size and fonts as `c` asks. */
function applyCase(c: Case) {
	if (c.rootPx) document.documentElement.style.fontSize = `${c.rootPx}px`;
	if (c.textSize) document.documentElement.dataset.textSize = c.textSize;
	if (c.fonts) document.documentElement.dataset.fonts = c.fonts;
}

const themeOf = (c: Case) => (c.theme ? builtInTheme(c.theme)!.css : undefined);

/** Renders `value` in a 1400×1000 window, in `c`'s theme and sizes. */
async function showCase(c: Case, value: unknown) {
	await page.viewport(1400, 1000);
	applyCase(c);
	return render(Preview, { value, theme: themeOf(c) });
}

describe('a field list lines up', () => {
	for (const c of CASES) {
		it(`in ${c.name}: icons, marks and chips on the capitals, every row as tall`, async () => {
			await showCase(c, order);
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
			await showCase(c, rows);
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
					tr.querySelector('.au-td[data-key="name"]')
					?? [...tr.querySelectorAll('.au-td')].find((td) =>
						td.textContent?.includes('Ann')
					)!;
				off.push(
					...offLine(name, tr.querySelectorAll('.au-boolean, .au-chip'))
				);
			}
			expect(heads.length).toBeGreaterThan(5);
			expect(off).toEqual([]);
		});
	}
});

describe('a task list lines up', () => {
	for (const c of CASES) {
		it(`in ${c.name}: each checkbox on its item's capitals`, async () => {
			applyCase(c);
			await render(Preview, {
				value: parseMarkdown('- [x] Packed\n- [ ] Shipped\n'),
				theme: themeOf(c)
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
			applyCase(c);
			await render(DisplaySettingsMenu, {
				settings: new DisplaySettings(),
				savesView: true
			});
			await page.getByRole('button').first().click();
			await expect.element(page.getByRole('dialog')).toBeVisible();
			await document.fonts.ready;
			const labels = [...document.querySelectorAll('.check-label')];
			expect(labels.length).toBe(2);
			const headings = [...document.querySelectorAll('.settings-title')];
			expect(headings.length).toBeGreaterThan(2);
			const off = [
				...labels.flatMap((l) => offLine(l, l.querySelectorAll('.checkbox'))),
				...headings.flatMap((h) => offLine(h, h.querySelectorAll('svg')))
			];
			expect(off).toEqual([]);
		});
	}
});

describe('the outline lines up', () => {
	for (const c of CASES.filter((c) => !c.theme)) {
		it(`in ${c.name}: each chevron on its line's capitals, turned while open`, async () => {
			await page.viewport(1400, 1000);
			applyCase(c);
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
			await showCase(c, doc);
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
			applyCase(c);
			await render(BrandLine, {});
			await document.fonts.ready;
			const line = document.querySelector('.au-brand a')!;
			expect(offLine(line, line.querySelectorAll('.logo'))).toEqual([]);
		});
	}
});

/**
 * Returns how far the middle of a select's arrow is from the middle of its box, read from a
 * picture: the arrow is a pseudo-element, which has no box to ask for. The text must end before
 * the last 1.5rem.
 */
async function arrowOff(select: HTMLSelectElement): Promise<number> {
	const png = await page.elementLocator(select).screenshot({ save: false });
	const bitmap = await createImageBitmap(
		await (await fetch(`data:image/png;base64,${png}`)).blob()
	);
	const scale = bitmap.width / select.getBoundingClientRect().width;
	const surface = new OffscreenCanvas(bitmap.width, bitmap.height).getContext(
		'2d'
	)!;
	surface.drawImage(bitmap, 0, 0);
	// Inside the border, at the end the arrow is at.
	const inset = Math.ceil(3 * scale);
	const left = bitmap.width - Math.round(24 * scale);
	const width = bitmap.width - inset - left;
	const { data } = surface.getImageData(
		left,
		inset,
		width,
		bitmap.height - 2 * inset
	);
	const inked: number[] = [];
	for (let i = 0; i < data.length; i += 4)
		if (Math.abs(data[i] - data[0]) > 24)
			inked.push(inset + Math.floor(i / 4 / width));
	expect(inked.length).toBeGreaterThan(0);
	const arrow = (inked[0] + inked.at(-1)! + 1) / 2;
	return (arrow - bitmap.height / 2) / scale;
}

describe('a select’s arrow sits in the middle of its box', () => {
	for (const c of CASES.filter((c) => !c.theme)) {
		it(`in ${c.name}: in small text and large, and in a box taller than its line`, async () => {
			applyCase(c);
			const root = document.createElement('div');
			root.className = 'au-root';
			const select = (classes: string, style = '') =>
				`<select class="${classes}" style="width: 12rem; ${style}"><option>25</option></select>`;
			root.innerHTML = [
				select('form-control'),
				select('form-control', 'font-size: 0.875rem; line-height: 1.25rem'),
				select('tool-button compact tool-select'),
				select('tool-button tool-select'),
				select('form-control', 'height: 2.75rem')
			].join('');
			document.body.append(root);
			await document.fonts.ready;
			const off: number[] = [];
			for (const s of root.querySelectorAll('select'))
				off.push(await arrowOff(s));
			root.remove();
			expect(off.filter((o) => Math.abs(o) > 0.6)).toEqual([]);
		});
	}
});
