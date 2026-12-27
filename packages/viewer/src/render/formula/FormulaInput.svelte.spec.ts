// The formula box offers fields and functions as you type, and says what's wrong under it.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	shapeOfValues,
	type RecordShape
} from '@arbitrary-ui/core/infer/formula/shapes';
import FormulaInput from './FormulaInput.svelte';
import '../layout.css';

const row = shapeOfValues([
	{
		status: 'paid',
		customer: { name: 'Ann' },
		lines: [{ sku: 'A-1', qty: 2 }]
	}
]) as RecordShape;

const box = () => page.getByRole('combobox', { name: t('formula.label') });
const options = () =>
	[...document.querySelectorAll('[role="option"] .label')].map(
		(o) => o.textContent
	);

async function start(value = '') {
	await render(FormulaInput, { value, row });
	await userEvent.click(box());
}

describe('FormulaInput', () => {
	it('offers the fields matching what is typed, and Enter takes the one chosen', async () => {
		await start();
		await userEvent.keyboard('cu');
		await expect.poll(() => options()[0]).toBe('customer');
		await userEvent.keyboard('{Enter}.');
		await expect.poll(options).toContain('name');
		await userEvent.keyboard('{ArrowDown}{ArrowUp}{Enter}');
		await expect.element(box()).toHaveValue('customer.name');
	});

	it('writes a function to be called, then offers what goes in it; Esc closes the list', async () => {
		await start();
		await userEvent.keyboard('cou');
		await expect.poll(() => options()[0]).toBe('count');
		await userEvent.keyboard('{Enter}');
		await expect.element(box()).toHaveValue('count()');
		await expect.poll(options).toContain('lines');
		await userEvent.keyboard('{Escape}');
		expect(options()).toEqual([]);
		await expect.element(box()).toHaveAttribute('aria-expanded', 'false');
	});

	it('offers the list item’s fields inside brackets, and Ctrl+Space asks anywhere', async () => {
		await start('lines[]');
		await userEvent.keyboard('{End}{ArrowLeft}{Control>} {/Control}');
		await expect
			.poll(options)
			.toEqual(expect.arrayContaining(['sku', 'qty', 'row']));
	});

	it('says what to write instead of an operator from another language', async () => {
		await start("status = 'paid'");
		await userEvent.keyboard('{Home}');
		await expect.element(page.getByText(t('formula.assign'))).toBeVisible();
		await expect.element(box()).toHaveAttribute('aria-invalid', 'true');
	});

	it('fixes an operator from another language with Ctrl+. or the Fix button, the cursor kept', async () => {
		await start();
		await userEvent.keyboard('paid and status ');
		await expect
			.element(page.getByRole('button', { name: t('formula.fix') }))
			.toBeVisible();
		await userEvent.keyboard('{Control>}.{/Control}');
		await expect.element(box()).toHaveValue('paid && status ');
		await userEvent.keyboard("= 'x'");
		await page.getByRole('button', { name: t('formula.fix') }).click();
		await expect.element(box()).toHaveValue("paid && status == 'x'");
		expect((box().element() as HTMLTextAreaElement).selectionStart).toBe(21);
	});

	it('colors the formula in a copy under the box, as large as the box, the mistake underlined', async () => {
		await start(
			"lines[].qty.sum() and status = 'paid' and more words to wrap the line twice over"
		);
		await userEvent.tab();
		const copy = document.querySelector<HTMLElement>('pre.highlight')!;
		const color = (text: string) =>
			[...copy.querySelectorAll('span')].find((s) => s.textContent === text)
				?.className ?? '';
		expect(color('sum')).toContain('au-syntax-function');
		expect(color('qty')).toContain('au-syntax-variable');
		expect(color("'paid'")).toContain('au-syntax-string');
		expect(color('and')).toContain('wrong');
		expect(copy.textContent).toBe(
			`${(box().element() as HTMLTextAreaElement).value} `
		);
		const a = copy.getBoundingClientRect();
		const b = box().element().getBoundingClientRect();
		expect([a.width, a.height]).toEqual([b.width, b.height]);
	});

	it('closes quotes and brackets as they open, steps over a closing one, and wraps a selection', async () => {
		await start();
		const value = () => (box().element() as HTMLTextAreaElement).value;
		await userEvent.keyboard("status == 'paid");
		expect(value()).toBe("status == 'paid'");
		await userEvent.keyboard("' && count(lines[[");
		// Brackets open before the call's closing one too.
		expect(value()).toBe("status == 'paid' && count(lines[])");
		await userEvent.keyboard('qty > 1]) ');
		expect(value()).toBe("status == 'paid' && count(lines[qty > 1]) ");
		// Inside a text a quote is text; Backspace in an empty pair takes both halves.
		await userEvent.keyboard('{Escape}(');
		await userEvent.keyboard('{Backspace}');
		expect(value()).toBe("status == 'paid' && count(lines[qty > 1]) ");
		const el = box().element() as HTMLTextAreaElement;
		el.setSelectionRange(12, 12);
		await userEvent.keyboard('"');
		expect(value()).toBe("status == 'p\"aid' && count(lines[qty > 1]) ");
		await userEvent.keyboard('{Backspace}');
		el.setSelectionRange(0, 6);
		await userEvent.keyboard('`');
		expect(value()).toBe("`status` == 'paid' && count(lines[qty > 1]) ");
	});

	it('writes a picked function with its closing parenthesis, the cursor inside', async () => {
		await start();
		await userEvent.keyboard('lowe{Enter}');
		await expect.element(box()).toHaveValue('lower()');
		expect((box().element() as HTMLTextAreaElement).selectionStart).toBe(6);
	});

	it('notes what would go wrong once the text reads, with the fix the checker knows', async () => {
		const valuesOf = (field: string) =>
			field === 'status'
				? new Map<unknown, number>([['paid', 312]])
				: undefined;
		await render(FormulaInput, { value: "statuss == 'Paid'", row, valuesOf });
		await expect
			.element(
				page.getByText(
					t('formula.noFieldSuggest', { name: 'statuss', suggestion: 'status' })
				)
			)
			.toBeVisible();
		await page.getByRole('button', { name: t('formula.fix') }).click();
		await expect.element(box()).toHaveValue("status == 'Paid'");
		await userEvent.tab();
		await expect
			.element(
				page.getByText(
					t('formula.caseOnly', {
						written: 'Paid',
						value: 'paid',
						count: 312,
						n: '312'
					})
				)
			)
			.toBeVisible();
		await page.getByRole('button', { name: t('formula.fix') }).click();
		await expect.element(box()).toHaveValue("status == 'paid'");
	});

	it('keeps quiet about what is still open at the end while typing there', async () => {
		await start();
		await userEvent.keyboard('price * ');
		expect(document.querySelector('.problem')).toBeNull();
		await userEvent.tab();
		await expect
			.element(page.getByText(t('formula.expectedValue')))
			.toBeVisible();
	});
});

describe('FormulaInput’s list, at the word it completes', () => {
	it('opens under the word being typed, not at the box’s start', async () => {
		await start('customer.name.lower() == customer.');
		await userEvent.keyboard('{End}{Control>} {/Control}');
		await expect
			.poll(() => document.querySelector('[role="listbox"]'))
			.toBeTruthy();
		const listLeft = document
			.querySelector('[role="listbox"]')!
			.getBoundingClientRect().left;
		const boxLeft = box().element().getBoundingClientRect().left;
		expect(listLeft).toBeGreaterThan(boxLeft + 100);
	});

	it('offers the compared field’s values inside a text, as soon as its quote opens', async () => {
		const valuesOf = (field: string) =>
			field === 'status'
				? new Map<unknown, number>([
						['paid', 312],
						['refunded', 4]
					])
				: undefined;
		await render(FormulaInput, { value: '', row, valuesOf });
		await userEvent.click(box());
		await userEvent.keyboard("status == '");
		await expect.poll(options).toEqual(['paid', 'refunded']);
		// The text is still open where you type: no note about its closing quote yet.
		expect(document.querySelector('.problem')).toBeNull();
		await userEvent.keyboard('re{Enter}');
		await expect.element(box()).toHaveValue("status == 'refunded'");
	});
});

describe('the list of suggestions near the window’s foot', () => {
	const many = shapeOfValues([
		Object.fromEntries(
			Array.from({ length: 12 }, (_, i) => [`field${i + 1}`, i])
		)
	]) as RecordShape;
	const rect = (selector: string) =>
		document.querySelector(selector)!.getBoundingClientRect();
	const list = () => document.querySelector<HTMLElement>('[role="listbox"]');
	/** Measures the space between the box and the list: under it, or over it. */
	const under = () => rect('[role="listbox"]').top - rect('textarea').bottom;
	const over = () => rect('textarea').top - rect('[role="listbox"]').bottom;

	it('shows whole above the box, stays at it through a scroll, and closes once the box is gone', async () => {
		await page.viewport(1000, 640);
		// A page that scrolls, the box near the foot of the first screen.
		document.body.style.padding = '560px 0 900px';
		onTestFinished(() => {
			document.body.style.padding = '';
			scrollTo(0, 0);
		});
		await render(FormulaInput, { value: '', row: many });
		await userEvent.click(box());
		await userEvent.keyboard('{Control>} {/Control}');
		await expect.poll(list).toBeTruthy();
		await expect.poll(() => Math.round(over())).toBe(2);
		expect(rect('[role="listbox"]').top).toBeGreaterThanOrEqual(0);
		// At its full height (16rem), none of it past an edge.
		expect(list()!.offsetHeight).toBe(256);

		// Still room above: it moves with the box.
		scrollBy(0, 150);
		await expect.poll(() => Math.round(over())).toBe(2);
		// The box near the top: only below does it fit.
		scrollBy(0, 370);
		await expect.poll(() => Math.round(under())).toBe(2);
		expect(rect('[role="listbox"]').bottom).toBeLessThanOrEqual(innerHeight);

		scrollBy(0, 400);
		await expect.poll(list).toBeNull();
	});
});
