import { describe, expect, it } from 'vitest';
import { show } from '../table-testing';

const fits =
	'Labels, formats, hidden columns and charts; saved beside the file as name.aui.json';
/** Holds three lines, short of the four that open text in the row below: two show. */
const cut =
	'Three lines of it:\nLabels and formats\nhidden columns and charts, saved beside the file';

const cellText = (text: string) =>
	[...document.querySelectorAll<HTMLElement>('.cell-text')].find((el) =>
		el.textContent?.startsWith(text.slice(0, 40))
	)!;

describe("a table cell's long text", () => {
	it('opens on a click only when its two lines hide some of it', async () => {
		await show([
			{ do: 'Write options', see: fits },
			{ do: 'Read on', see: cut }
		]);
		await expect
			.poll(() => document.querySelectorAll('.cell-text').length)
			.toBe(2);
		await expect
			.poll(() => cellText(cut).getAttribute('aria-disabled'))
			.toBe('false');

		const whole = cellText(fits);
		expect(whole.getAttribute('aria-disabled')).toBe('true');
		expect(getComputedStyle(whole).cursor).not.toBe('pointer');
		whole.click();
		await new Promise((r) => requestAnimationFrame(r));
		expect(whole.classList.contains('whole')).toBe(false);

		const hidden = cellText(cut);
		expect(getComputedStyle(hidden).cursor).toBe('pointer');
		hidden.click();
		await expect.poll(() => hidden.classList.contains('whole')).toBe(true);
	});
});
