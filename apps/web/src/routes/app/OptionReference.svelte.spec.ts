import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import OptionReference from './OptionReference.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const text = '{\n\t"$": { "view": "code", "label": "Orders" }\n}';
const show = (offset: number | undefined) =>
	render(OptionReference, {
		text,
		offset,
		format: { locale: 'en-US', timeZone: 'UTC' },
		theme: ''
	});
const reference = () => document.querySelector('.option-reference')!;

describe('the options reference', () => {
	it('shows the option under the cursor, the value it is on in bold', async () => {
		await show(text.indexOf('"code"') + 2);
		await expect
			.poll(() => reference().querySelector('h1')?.textContent?.trim())
			.toBe('view');
		expect(reference().querySelector('strong')?.textContent).toBe('"code"');
		expect(reference().textContent).toContain('Shows the text as written');
	});

	it('every option where the cursor is on none', async () => {
		await show(text.indexOf('"$"') + 1);
		await expect
			.poll(() => reference().querySelector('h1')?.textContent?.trim())
			.toBe('Aui file schema');
		expect(reference().textContent).toContain('linkTemplate');
	});
});
