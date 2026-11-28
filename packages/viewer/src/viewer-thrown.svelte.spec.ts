import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import './render/layout.css';
import Viewer from './Viewer.svelte';

// A reader whose failure isn't an Error: a plugin's or a library's `throw 'text'`.
vi.mock('./source', async (original) => ({
	...(await original<typeof import('./source')>()),
	readDocument: () => {
		throw 'the text stops at line 3';
	}
}));

it('says what a reading that threw something other than an Error said', async () => {
	await render(Viewer, {
		doc: {
			text: '{',
			auiOptions: {},
			format: { locale: 'en-US', timeZone: 'UTC' },
			theme: '',
			css: '',
			language: 'en'
		}
	});
	await expect
		.element(page.getByText('the text stops at line 3'))
		.toBeInTheDocument();
});
