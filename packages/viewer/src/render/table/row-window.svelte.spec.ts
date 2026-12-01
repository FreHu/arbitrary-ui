import { expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { show } from '../table-testing';

const rows = Array.from({ length: 5000 }, (_, i) => ({
	name: `file-${i}`,
	size: i
}));
const unpaged = { $: { pager: 'none' as const } };

/** Lists the names of the rows drawn. */
const drawn = () =>
	[...document.querySelectorAll('tr.au-row')].map(
		(tr) => tr.querySelector('.au-td')?.textContent?.trim() ?? ''
	);
/** Finds the box that scrolls the table up and down: the nearest around it that can. */
const scroller = () => {
	for (
		let p = document.querySelector('table')?.parentElement;
		p;
		p = p.parentElement
	)
		if (
			p.scrollHeight > p.clientHeight + 1
			&& getComputedStyle(p).overflowY !== 'visible'
		)
			return p;
	return document.scrollingElement!;
};

it('pager none: no pages, only the rows on screen drawn, every one reached by scrolling', async () => {
	await show(rows, unpaged);
	await expect.poll(() => drawn().length).toBeGreaterThan(10);
	expect(drawn().length).toBeLessThan(200);
	expect(document.querySelector('.pager')).toBeNull();
	// The spacers below hold the rest: the page is as tall as every row drawn would make it.
	expect(scroller().scrollHeight).toBeGreaterThan(5000 * 20);
	scroller().scrollTop = scroller().scrollHeight;
	await expect.poll(drawn).toContain('file-4999');
	expect(drawn().length).toBeLessThan(200);
});

it('pager none: a reveal far down scrolls to its row and flashes it', async () => {
	const { rerender } = await show(rows, unpaged);
	await expect.poll(() => drawn().length).toBeGreaterThan(10);
	await rerender({ reveal: { path: [4000, 'name'], seq: 1 } });
	await expect
		.poll(() => document.querySelector<HTMLElement>('.au-flash')?.dataset.path)
		.toBe('[4000,"name"]');
	expect(drawn().length).toBeLessThan(200);
});

it('pager none: End on the focused table moves to the last row and draws it', async () => {
	await show(rows, unpaged);
	await expect.poll(() => drawn().length).toBeGreaterThan(10);
	document.querySelector<HTMLElement>('table')!.focus();
	await userEvent.keyboard('{End}');
	await expect.poll(drawn).toContain('file-4999');
	expect(document.querySelector('tr.au-active')?.textContent).toContain(
		'file-4999'
	);
});
