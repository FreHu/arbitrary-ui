import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { DocumentFind } from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
import StatusBar from './StatusBar.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const value = {
	team: [
		{ name: 'Ana', city: 'Brno' },
		{ name: 'Petr', city: 'Brno' }
	]
};

let stop: (() => void) | undefined;
afterEach(() => stop?.());
beforeEach(() => localStorage.clear());

/** Shows the status bar over a find set to `value`. */
async function showBar(
	license: { licensee?: string; onlicense?: () => void } = {}
) {
	let find!: DocumentFind;
	stop = $effect.root(() => {
		find = new DocumentFind();
	});
	find.setDocument(value);
	await render(StatusBar, {
		find,
		name: 'team.json',
		words: { auiOptions: {}, format: {} },
		disabled: false,
		filled: false,
		onfill: () => {},
		onlicense: () => {},
		...license
	});
	return find;
}

describe('the status bar', () => {
	it('names what it searches and lists the matches above it once typed into', async () => {
		const find = await showBar();
		const box = page.getByRole('searchbox');
		await expect
			.element(box)
			.toHaveAttribute('placeholder', expect.stringContaining('team.json'));
		await userEvent.type(box, 'brno');
		await expect.poll(() => find.found?.total).toBe(2);
		await expect
			.poll(() => document.querySelectorAll('.au-find-panel').length)
			.toBe(1);
	});

	it('puts the list away on Esc, and empties the box on the next', async () => {
		const find = await showBar();
		const box = page.getByRole('searchbox');
		await userEvent.type(box, 'brno');
		await expect.poll(() => find.found?.total).toBe(2);
		await userEvent.keyboard('{Escape}');
		await expect
			.poll(() => document.querySelectorAll('.au-find-panel').length)
			.toBe(0);
		expect(find.query).toBe('brno');
		await userEvent.keyboard('{Escape}');
		expect(find.query).toBe('');
	});

	it('shows no license badge without a key', async () => {
		await showBar();
		await expect
			.element(page.getByRole('button', { name: /^Arbitrary UI/ }))
			.not.toBeInTheDocument();
	});

	it('names the licensee once a key is valid, and opens the settings from there', async () => {
		let opened = 0;
		await showBar({ licensee: 'Acme Inc.', onlicense: () => opened++ });
		const badge = page.getByRole('button', {
			name: 'Arbitrary UI · Acme Inc.'
		});
		await expect.element(badge).toBeVisible();
		await badge.click();
		expect(opened).toBe(1);
	});
});
