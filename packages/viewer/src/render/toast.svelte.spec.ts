import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { focused } from './keyboard-testing';
import { toast } from './toast';
import './layout.css';

const toasts = () => document.querySelectorAll('.au-toast');

/** Puts a focused button on the page, where the reader was when the toast came. */
function focusedButton() {
	const b = document.body.appendChild(document.createElement('button'));
	b.textContent = 'Copy';
	b.focus();
	return b;
}

describe('toast', () => {
	afterEach(() => {
		vi.useRealTimers();
		for (const el of toasts()) el.remove();
		document.body.replaceChildren();
	});

	it('leaves the focus where it was when it has no action', () => {
		const b = focusedButton();
		toast('Copied.');
		expect(focused()).toBe(b);
		expect(toasts()[0].getAttribute('role')).toBe('status');
	});

	it('takes the focus onto its action, which Enter runs, and gives it back', async () => {
		const b = focusedButton();
		const run = vi.fn();
		toast('Refused.', b, { action: { label: 'Download PNG', run } });
		expect(focused()?.textContent).toBe('Download PNG');
		await userEvent.keyboard('{Enter}');
		expect(run).toHaveBeenCalledOnce();
		expect(toasts()).toHaveLength(0);
		expect(focused()).toBe(b);
	});

	it('closes on Esc without running its action, and gives the focus back', async () => {
		const b = focusedButton();
		const run = vi.fn();
		const outer = vi.fn();
		document.addEventListener('keydown', outer);
		toast('Refused.', b, { action: { label: 'Download PNG', run } });
		await userEvent.keyboard('{Escape}');
		document.removeEventListener('keydown', outer);
		expect(run).not.toHaveBeenCalled();
		expect(outer).not.toHaveBeenCalled();
		expect(toasts()).toHaveLength(0);
		expect(focused()).toBe(b);
	});

	it('stays while its action has the focus, and goes once the focus leaves', () => {
		vi.useFakeTimers();
		const b = focusedButton();
		toast('Refused.', b, {
			ms: 1000,
			action: { label: 'Download PNG', run: vi.fn() }
		});
		vi.advanceTimersByTime(5000);
		expect(toasts()).toHaveLength(1);
		b.focus();
		vi.advanceTimersByTime(1000);
		expect(toasts()).toHaveLength(0);
	});
});
