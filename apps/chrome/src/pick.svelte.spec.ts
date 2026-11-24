// pick.js runs as a plain script in a real page: these put it into this one, with a stand-in for the
// handle relay.js gives it, and drive it with the pointer events a person's mouse would send.
import { afterEach, describe, expect, it } from 'vitest';
import source from '../public/pick.js?raw';
import type { PickedBlock, RelayHandle } from './capture';

type Marked = {
	arbitraryUiRelay?: RelayHandle;
	arbitraryUiPicker?: { stop(): void };
};
const marks = window as unknown as Marked;

/** Puts pick.js in, as background.js does after relay.js, and records what it hands relay.js. */
function start() {
	const picked: PickedBlock[] = [];
	const picking: boolean[] = [];
	marks.arbitraryUiRelay = {
		pick: (b) => void picked.push(b),
		picking: (on) => void picking.push(on)
	};
	new Function(source)();
	return { picked, picking };
}

/** Sends what a mouse sends moving onto `el` and, unless `move` only, clicking it. */
function point(el: Element, move = false) {
	const r = el.getBoundingClientRect();
	const at = {
		bubbles: true,
		cancelable: true,
		clientX: r.left + 2,
		clientY: r.top + 2
	};
	el.dispatchEvent(new MouseEvent('mousemove', at));
	if (move) return;
	for (const type of [
		'pointerdown',
		'mousedown',
		'pointerup',
		'mouseup',
		'click'
	])
		el.dispatchEvent(
			type.startsWith('pointer')
				? new PointerEvent(type, at)
				: new MouseEvent(type, at)
		);
}

/** Finds the outline pick.js draws: the one element it adds to the page. */
const outline = () =>
	[...document.documentElement.children].find(
		(e) => e !== document.head && e !== document.body
	) as HTMLElement | undefined;

afterEach(() => {
	marks.arbitraryUiPicker?.stop();
	delete marks.arbitraryUiRelay;
	document.body.innerHTML = '';
	window.getSelection()?.removeAllRanges();
});

describe('pick.js', () => {
	it('outlines the code block under the pointer, and hands over its text, line breaks kept, on a click', () => {
		document.body.innerHTML =
			'<pre id="orders"><code>id,amount\n1,20\n2,35</code></pre>';
		const { picked, picking } = start();
		expect(picking).toEqual([true]);
		const code = document.querySelector('code')!;
		point(code, true);
		const box = outline()!;
		expect(box.style.display).toBe('block');
		expect(box.style.width).toBe(
			`${document.querySelector('pre')!.getBoundingClientRect().width}px`
		);
		point(code);
		expect(picked).toEqual([
			{ text: 'id,amount\n1,20\n2,35', label: 'pre#orders', code: true }
		]);
		expect(picking).toEqual([true, false]);
		expect(outline()).toBeUndefined();
		expect(document.documentElement.style.cursor).toBe('');
	});

	it("reads a table's rows as tab-separated cells, named as a TSV file", () => {
		document.body.innerHTML = `<table class="prices">
			<tr><th>Item</th><th>Price</th></tr>
			<tr><td>Tea <b>green</b></td><td>3.50</td></tr>
		</table>`;
		const { picked } = start();
		point(document.querySelector('b')!);
		expect(picked).toEqual([
			{
				text: 'Item\tPrice\nTea green\t3.50',
				label: 'table.prices',
				name: 'table.tsv'
			}
		]);
	});

	it("takes a text box's whole value", () => {
		document.body.innerHTML = '<textarea>{"a": 1}</textarea>';
		const { picked } = start();
		point(document.querySelector('textarea')!);
		expect(picked).toEqual([
			{ text: '{"a": 1}', label: 'textarea', code: true }
		]);
	});

	it("keeps the click from the page: a link isn't followed, the page's own handler doesn't run", () => {
		document.body.innerHTML = '<pre><a href="#elsewhere">[1, 2]</a></pre>';
		let pageSaw = 0;
		document.body.addEventListener('click', () => pageSaw++);
		start();
		point(document.querySelector('a')!);
		expect(pageSaw).toBe(0);
		expect(location.hash).not.toBe('#elsewhere');
	});

	it('stops on Esc, handing over nothing', () => {
		document.body.innerHTML = '<pre>[1, 2]</pre>';
		const { picked, picking } = start();
		document.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: 'Escape',
				bubbles: true,
				cancelable: true
			})
		);
		point(document.querySelector('pre')!);
		expect(picked).toEqual([]);
		expect(picking).toEqual([true, false]);
		expect(outline()).toBeUndefined();
	});

	it('hands over the selection at once, named by its first words, when there is one', () => {
		document.body.innerHTML =
			'<p>status: shipped\namount: 12.50 and a good deal more text after that</p>';
		const range = document.createRange();
		range.selectNodeContents(document.querySelector('p')!);
		window.getSelection()!.addRange(range);
		const { picked, picking } = start();
		expect(picking).toEqual([]);
		expect(picked).toHaveLength(1);
		expect(picked[0].text).toContain('status: shipped');
		expect(picked[0].label).toBe('status: shipped amount: 12.50 and a good…');
		expect(picked[0].code).toBe(false);
	});

	it('marks text selected inside a code block as code', () => {
		document.body.innerHTML = '<pre><code>if x:\n    run()</code></pre>';
		const range = document.createRange();
		range.selectNodeContents(document.querySelector('code')!);
		window.getSelection()!.addRange(range);
		const { picked } = start();
		expect(picked).toEqual([
			{ text: 'if x:\n    run()', label: 'if x: run()', code: true }
		]);
	});

	it('does nothing without relay.js to hand to', () => {
		document.body.innerHTML = '<pre>[1]</pre>';
		new Function(source)();
		expect(outline()).toBeUndefined();
		expect(marks.arbitraryUiPicker).toBeUndefined();
	});

	it('started again while picking, leaves one outline and one picker', () => {
		document.body.innerHTML = '<pre>[1]</pre>';
		const { picking } = start();
		new Function(source)();
		expect(picking).toEqual([true, false, true]);
		point(document.querySelector('pre')!, true);
		const added = [...document.documentElement.children].filter(
			(e) => e !== document.head && e !== document.body
		);
		expect(added).toHaveLength(1);
	});
});
