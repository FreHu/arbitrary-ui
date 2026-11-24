import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import Banner from './Banner.svelte';
import SchemaMadeBar from './SchemaMadeBar.svelte';
import ExampleChangedBar from './ExampleChangedBar.svelte';
import LinkedFileBar from './LinkedFileBar.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const text = createRawSnippet(() => ({ render: () => '<span>Words</span>' }));
const actions = createRawSnippet(() => ({
	render: () => '<button>Go</button>'
}));

describe('the banner row', () => {
	it('keeps a button its size and lets the words take the width left', async () => {
		await render(Banner, {
			tone: 'note',
			children: text,
			actions
		});
		const button = page.getByRole('button', { name: 'Go' }).element();
		expect(getComputedStyle(button).flexShrink).toBe('0');
		expect(getComputedStyle(button.parentElement!).display).toBe('flex');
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
		for (const b of buttons) {
			expect(getComputedStyle(b).flexShrink).toBe('0');
			expect(getComputedStyle(b.parentElement!).display).toBe('flex');
		}
	});
});
