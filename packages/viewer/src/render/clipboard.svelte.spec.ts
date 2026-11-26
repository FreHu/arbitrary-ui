import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { copyFormats, copyText, fillCopy } from './clipboard';
import { watchCopies } from './clipboard-testing';
import './layout.css';

const toasts = () => document.querySelectorAll('.au-toast');

/** Puts a button on the page that runs `onclick`, for copies a click makes. */
function button(onclick: (e: MouseEvent) => void) {
	const b = document.body.appendChild(document.createElement('button'));
	b.textContent = 'Copy';
	b.onclick = onclick;
	return page.getByRole('button', { name: 'Copy' });
}

describe('copying', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		for (const el of toasts()) el.remove();
		document.body.replaceChildren();
	});

	it('from a click, writes text and HTML as one copy through the copy command, without the clipboard API', async () => {
		const copies = watchCopies();
		await button(() => {
			copyFormats({ text: 'a\tb', html: '<table></table>' });
		}).click();
		expect(copies.copies).toEqual([{ text: 'a\tb', html: '<table></table>' }]);
		expect(navigator.clipboard.write).not.toHaveBeenCalled();
		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
		expect(toasts()).toHaveLength(0);
		copies.restore();
	});

	it('falls back to the clipboard API where the copy command copies nothing', async () => {
		const copies = watchCopies();
		vi.spyOn(document, 'execCommand').mockReturnValue(false);
		await copyText('x');
		expect(copies.copies).toEqual([{ text: 'x' }]);
		copies.restore();
	});

	it('fills a copy event the person made: Ctrl+C', async () => {
		const copies = watchCopies();
		const input = document.body.appendChild(document.createElement('input'));
		input.addEventListener('copy', (e) =>
			fillCopy(e, { text: 'one', html: '<b>one</b>' })
		);
		input.focus();
		await userEvent.keyboard('{Control>}c{/Control}');
		await expect
			.poll(() => copies.copies)
			.toEqual([{ text: 'one', html: '<b>one</b>' }]);
		copies.restore();
	});

	it("says it couldn't, inside the viewer it was asked from, when the browser refuses both ways", async () => {
		vi.spyOn(document, 'execCommand').mockReturnValue(false);
		vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
			new DOMException('Document is not focused.', 'NotAllowedError')
		);
		const root = document.createElement('div');
		root.className = 'au-root';
		const b = root.appendChild(document.createElement('button'));
		document.body.append(root);
		await copyText('x', b);
		await expect
			.poll(() => root.querySelector('[role="status"]')?.textContent)
			.toMatch(/^Couldn't copy/);
		expect(toasts()[0].matches(':popover-open')).toBe(true);
	});
});
