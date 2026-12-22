import { expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { show } from '../table-testing';
import { PRINTED_LINES } from './row-window.svelte';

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

it('no pages by the reader’s setting: a table’s own pager option wins over it', async () => {
	const paging = { controls: 'none' as const };
	const { rerender } = await show(rows, {}, undefined, { paging });
	expect(document.querySelector('.pager')).toBeNull();
	expect(scroller().scrollHeight).toBeGreaterThan(5000 * 20);
	await rerender({ auiOptions: { $: { pager: 'bottom' } } });
	await expect.poll(() => document.querySelector('.pager')).toBeTruthy();
});

it('no pages: cards keep theirs', async () => {
	await show(rows, { $: { pager: 'none', cards: true } });
	await expect.poll(() => document.querySelector('.pager')).toBeTruthy();
	expect(drawn()).toHaveLength(25);
});

it('no pages: rows with a line of detail under them still scroll to the place asked for', async () => {
	await show(rows, { ...unpaged, '$[].size': { detail: true } });
	const box = scroller();
	// The first scroll measures the rows, the second goes by what they measure.
	for (const to of [0.1, 0.5]) {
		box.scrollTop = box.scrollHeight * to;
		await expect
			.poll(() => drawn().some((n) => Math.abs(+n.slice(5) - 5000 * to) < 100))
			.toBe(true);
	}
});

it('no pages: paper gets the first items, and says how many of all', async () => {
	await show(rows, unpaged);
	dispatchEvent(new Event('beforeprint'));
	const [printed, note] = [
		drawn().length,
		document.querySelector('.print-cut')?.textContent?.trim()
	];
	dispatchEvent(new Event('afterprint'));
	expect(printed).toBe(PRINTED_LINES);
	expect(note).toBe(
		t('table.printedItems', { shown: '1,000', total: '5,000' })
	);
	await expect.poll(() => drawn().length).toBeLessThan(200);
});

it('no pages: tall rows after short ones scroll by, and the table stays', async () => {
	// Drawing the tall ones raises the height a row is taken to have, which moves the window off them.
	const uneven = rows.map((r, i) => ({
		...r,
		note: i < 200 ? 'short' : 'lorem ipsum '.repeat(20)
	}));
	await show(uneven, unpaged);
	const box = scroller();
	for (let i = 0; i < 60; i++) {
		box.scrollTop += 150;
		await new Promise(requestAnimationFrame);
	}
	await expect.poll(() => Number(drawn()[0]?.slice(5))).toBeGreaterThan(50);
});
