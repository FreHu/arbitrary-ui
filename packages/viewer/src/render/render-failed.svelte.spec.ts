import { afterAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { uninstall } from '@arbitrary-ui/core/plugins';
import { install } from '../plugins';
import Preview from './Preview.svelte';
import ThrowsTesting from './ThrowsTesting.svelte';
import './layout.css';

// Installs a plugin whose view throws for any object holding `explode`.
install({
	name: 'throws',
	views: [
		{
			name: 'throws',
			detect: (v) =>
				typeof v === 'object' && v !== null && 'explode' in v ? v : undefined,
			placement: 'instead'
		}
	],
	components: { throws: ThrowsTesting }
});
afterAll(() => uninstall('throws'));

describe('a value that throws while it shows', () => {
	it('costs its own place, shown as the data has it, and the rest of the document still shows', async () => {
		await render(Preview, {
			value: {
				name: 'Ann',
				broken: { explode: true },
				after: 'still here'
			}
		});
		await expect.element(page.getByText('still here')).toBeVisible();
		await expect.element(page.getByText('Ann')).toBeVisible();
		const failed = document.querySelector<HTMLElement>('.au-render-failed');
		expect(failed?.textContent?.trim()).toBe('{"explode":true}');
		// The error is a bug, logged by the boundary; the reader isn't shown it.
		expect(failed?.dataset.tooltip).toBeUndefined();
	});

	it('as the whole document, shows the document as the data has it', async () => {
		await render(Preview, { value: { explode: 'everywhere' } });
		await expect
			.poll(() =>
				document.querySelector('.au-render-failed')?.textContent?.trim()
			)
			.toBe('{"explode":"everywhere"}');
	});
});
