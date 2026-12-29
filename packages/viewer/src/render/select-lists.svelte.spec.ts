// The list a select opens is drawn by the page, whatever the select's class, and its keys are its own.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it, onTestFinished } from 'vitest';
import { userEvent } from 'vitest/browser';
import { editing } from '../document/value-edits-testing';
import { takesTyping } from './typing';
import './layout.css';

describe('a select', () => {
	it.each(['light', 'dark'])(
		'without a class opens its list in the page’s colors, %s',
		(scheme) => {
			const root = document.documentElement;
			root.dataset.colorScheme = scheme;
			const page = document.createElement('div');
			page.innerHTML =
				'<p style="color: var(--color-ink)"></p><select style="color: rebeccapurple"><option>A</option><option>B</option></select>';
			document.body.append(page);
			onTestFinished(() => {
				page.remove();
				delete root.dataset.colorScheme;
			});
			const select = page.querySelector('select')!;
			expect(getComputedStyle(select).appearance).toBe('base-select');
			expect(getComputedStyle(select.options[1]).color).toBe(
				getComputedStyle(page.querySelector('p')!).color
			);
		}
	);
});

describe('the list of a callout’s kinds', () => {
	const MD = '> [!IMPORTANT]\n> Decide *now*.\n\nAfter.\n';
	const list = () =>
		document.querySelector<HTMLSelectElement>('.cm-lp-callout-kind select')!;
	const field = () => document.querySelector('.au-prose-field .cm-content');
	const on = () => document.activeElement as HTMLElement;
	/** Opens the callout, types into it, and opens the list of its kinds. */
	async function open() {
		const e = editing(MD, 'a.md');
		await expect
			.poll(() => document.querySelector('.au-callout p em'))
			.toBeTruthy();
		await userEvent.click(document.querySelector('.au-callout p em')!);
		await expect.poll(() => field()?.contains(on())).toBe(true);
		await userEvent.keyboard('{Control>}{End}{/Control}XY');
		await userEvent.click(list());
		await expect.poll(() => list().matches(':open')).toBe(true);
		return e;
	}

	it('has each kind’s icon in its color, the one it is marked', async () => {
		await open();
		const looks = [...list().options].map((o) => {
			const { maskImage, backgroundColor } = getComputedStyle(o, '::before');
			expect(maskImage).toContain('svg');
			return backgroundColor;
		});
		expect(new Set(looks).size).toBe(5);
		expect(list().selectedOptions[0].value).toBe('important');
	});

	it('takes a letter for itself: it jumps to a kind, and is no shortcut of the page', async () => {
		await open();
		await userEvent.keyboard('w');
		expect(on().textContent).toBe(
			t('value.markdownCallout', { kind: 'warning' })
		);
		expect(takesTyping(on())).toBe(true);
	});

	it('closes on Esc, the field open with what was typed; Enter writes the kind', async () => {
		const { host } = await open();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => list().matches(':open')).toBe(false);
		expect(field()?.textContent).toContain('XY');
		await userEvent.click(list());
		await userEvent.keyboard('{ArrowDown}{Enter}');
		await expect.poll(() => field()?.contains(on())).toBe(true);
		expect(field()?.textContent).toContain('XY');
		await userEvent.keyboard('{Escape}');
		await expect
			.poll(() => host.text)
			.toBe('> [!WARNING]\n> Decide *now*.XY\n\nAfter.\n');
	});
});
