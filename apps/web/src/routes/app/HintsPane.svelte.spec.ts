import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import HintsPane from './HintsPane.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

beforeEach(() => localStorage.clear());

/** Shows the Hints tab holding `text`, with the reference or without, `width` px wide. */
async function show(text: string, reference: boolean, width = 900) {
	await page.viewport(width, 700);
	return render(HintsPane, {
		text,
		reference,
		dark: false,
		look: '',
		format: { locale: 'en-US', timeZone: 'UTC' },
		theme: ''
	});
}

const split = () => document.querySelector<HTMLElement>('.hints-split')!;

describe('the Hints tab', () => {
	it('shows a sample over empty hints, and none over hints written', async () => {
		const { rerender } = await show('', false);
		await expect
			.poll(() => document.querySelector('.placeholder')?.textContent)
			.toContain('"format": "money"');
		await rerender({ text: '{}' });
		await expect.poll(() => document.querySelector('.placeholder')).toBeNull();
	});

	it('shows the reference beside the hints, with a line to size it by', async () => {
		await show('{}', true);
		await expect
			.poll(() => split().classList.contains('referenced'))
			.toBe(true);
		expect(split().classList.contains('stacked')).toBe(false);
		expect(document.querySelector('.hint-reference')).not.toBeNull();
		expect(split().querySelector('[role=separator]')).not.toBeNull();
	});

	it('puts the reference under the hints where the tab is narrow', async () => {
		await show('{}', true, 500);
		await expect.poll(() => split().classList.contains('stacked')).toBe(true);
	});
});
