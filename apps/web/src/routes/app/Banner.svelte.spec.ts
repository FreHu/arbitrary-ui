import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import Banner from './Banner.svelte';
import SchemaMadeBar from './SchemaMadeBar.svelte';
import ExampleChangedBar from './ExampleChangedBar.svelte';
import LinkedFileBar from './LinkedFileBar.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const text = createRawSnippet(() => ({ render: () => '<span>Words</span>' }));
const long = createRawSnippet(() => ({
	render: () =>
		'<span>The file changed on disk while you edited it here.</span>'
}));
const actions = createRawSnippet(() => ({
	render: () => '<button>Go</button>'
}));

describe('the banner row', () => {
	it('has the buttons beside the words, and under them where the row is narrow', async () => {
		onTestFinished(() => page.viewport(1000, 700));
		await page.viewport(1000, 700);
		await render(Banner, { tone: 'note', children: long, actions });
		const words = page
			.getByText('The file changed on disk while you edited it here.')
			.element();
		const button = page.getByRole('button', { name: 'Go' }).element();
		const top = () => button.getBoundingClientRect().top;
		expect(top()).toBeLessThan(words.getBoundingClientRect().bottom);
		await page.viewport(240, 700);
		expect(top()).toBeGreaterThanOrEqual(words.getBoundingClientRect().bottom);
	});

	it('is not a row without buttons', async () => {
		await render(Banner, { tone: 'note', children: text });
		const words = page.getByText('Words').element();
		expect(getComputedStyle(words.parentElement!).display).not.toBe('flex');
	});

	it('gives every bar with a button the same row', async () => {
		await render(SchemaMadeBar, {
			made: {
				breaks: [],
				more: 0,
				unchecked: undefined,
				name: 'a.schema.json',
				went: 'beside'
			},
			onreveal: () => {},
			ondismiss: () => {}
		});
		await render(ExampleChangedBar, { onreset: () => {} });
		await render(LinkedFileBar, {
			link: { folder: 'f', file: 'a.json' },
			problem: 'missing',
			onaction: () => {},
			ondismiss: () => {}
		});
		const buttons = page.getByRole('button').elements();
		expect(buttons.length).toBe(3);
		for (const b of buttons)
			expect(b.closest('.banner-row > .actions')).toBeTruthy();
	});
});
