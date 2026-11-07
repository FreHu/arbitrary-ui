import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';
import './layout.css';

const toasts = () => document.querySelectorAll('.au-toast');

describe('copyText', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		for (const el of toasts()) el.remove();
		document.body.replaceChildren();
	});

	it('copies without a word when the browser allows it', async () => {
		const write = vi
			.spyOn(navigator.clipboard, 'writeText')
			.mockResolvedValue();
		await copyText('a\tb');
		expect(write).toHaveBeenCalledWith('a\tb');
		expect(toasts()).toHaveLength(0);
	});

	it("says it couldn't, inside the viewer it was asked from, when the browser refuses", async () => {
		vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
			new DOMException('Document is not focused.', 'NotAllowedError')
		);
		const root = document.createElement('div');
		root.className = 'au-root';
		const button = root.appendChild(document.createElement('button'));
		document.body.append(root);
		await copyText('x', button);
		await expect
			.poll(() => root.querySelector('[role="status"]')?.textContent)
			.toMatch(/^Couldn't copy/);
		expect(toasts()[0].matches(':popover-open')).toBe(true);
	});
});
