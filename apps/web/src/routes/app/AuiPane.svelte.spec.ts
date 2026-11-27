import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import AuiPane from './AuiPane.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

beforeEach(() => localStorage.clear());

/** Shows the aui file's tab holding `text`, with the reference or without, `width` px wide. */
async function show(text: string, reference: boolean, width = 900) {
	await page.viewport(width, 700);
	return render(AuiPane, {
		text,
		reference,
		dark: false,
		look: '',
		format: { locale: 'en-US', timeZone: 'UTC' },
		theme: ''
	});
}

const split = () => document.querySelector<HTMLElement>('.aui-split')!;

describe("the aui file's tab", () => {
	it('shows a sample over empty options, and none over options written', async () => {
		const { rerender } = await show('', false);
		await expect
			.poll(() => document.querySelector('.placeholder')?.textContent)
			.toContain('"format": "money"');
		await rerender({ text: '{}' });
		await expect.poll(() => document.querySelector('.placeholder')).toBeNull();
	});

	it('shows the reference beside the options, with a line to size it by', async () => {
		await show('{}', true);
		await expect
			.poll(() => split().classList.contains('referenced'))
			.toBe(true);
		expect(split().classList.contains('stacked')).toBe(false);
		expect(document.querySelector('.option-reference')).not.toBeNull();
		expect(split().querySelector('[role=separator]')).not.toBeNull();
	});

	it('puts the reference under the options where the tab is narrow', async () => {
		await show('{}', true, 500);
		await expect.poll(() => split().classList.contains('stacked')).toBe(true);
	});
});
