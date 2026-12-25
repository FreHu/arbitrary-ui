import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '@arbitrary-ui/shipped/layout.css';
import ValueViewer from './ValueViewer.svelte';
import { touchScreen } from './render/touch-testing';

const orders = Array.from({ length: 200 }, (_, i) => ({
	id: i + 1,
	city: ['Brno', 'Praha'][i % 2]
}));

describe.each([
	['upright', 432, 842, 0],
	['in landscape', 842, 432, 0],
	// A browser that starts the page lower, as Safari does on an iPhone.
	['upright, the page starting lower', 402, 716, 16]
])(
	'a long table in an exported page on a phone %s',
	(_, width, height, lower) => {
		it('opens with its page controls whole on the screen', async () => {
			await touchScreen();
			await page.viewport(width, height);
			document.body.style.paddingTop = `${lower}px`;
			await render(ValueViewer, {
				value: orders,
				settings: {
					auiOptions: { $: { pageSize: 100 } },
					format: { locale: 'en-US' },
					theme: '',
					css: '',
					language: 'en'
				}
			});
			const pager = () =>
				document.querySelector('.pager-row')?.getBoundingClientRect();
			await expect.poll(() => pager()?.bottom).toBeLessThanOrEqual(height);
			// The box still takes what is left.
			expect(pager()!.bottom).toBeGreaterThan(height - 8);
			document.body.style.paddingTop = '';
		});
	}
);

it('a long table takes the room of what goes from above it', async () => {
	await page.viewport(1000, 900);
	const banner = document.createElement('div');
	banner.style.height = '80px';
	document.body.prepend(banner);
	onTestFinished(() => banner.remove());
	await render(ValueViewer, {
		value: orders,
		settings: {
			auiOptions: { $: { pageSize: 100 } },
			format: { locale: 'en-US' },
			theme: '',
			css: '',
			language: 'en'
		}
	});
	const box = () => document.querySelector('.au-table-box')?.clientHeight ?? 0;
	const bottom = () =>
		document.querySelector('.pager-row')?.getBoundingClientRect().bottom ?? 0;
	await expect.poll(() => Math.round(bottom())).toBe(900);
	const before = box();
	banner.remove();
	await expect.poll(box).toBe(before + 80);
});
