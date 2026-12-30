import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import '../render/layout.css';
import { bodyRows, heading, rightClick } from '../render/table-testing';
import { viewerDoc as doc } from './doc-testing';
import Viewer from '../Viewer.svelte';

// The reader's choices belong to one document, in every host: through Viewer.svelte (VS Code, the tag).

const ORDERS = '[{"id":1,"city":"Brno"},{"id":2,"city":"Vienna"}]';
const MORE =
	'[{"id":1,"city":"Brno"},{"id":2,"city":"Vienna"},{"id":3,"city":"Linz"}]';

const code = () => document.querySelector('.au-code-view pre');
const sortOf = (text: string) => heading(text).getAttribute('aria-sort');

async function showAsCode() {
	await expect.poll(() => bodyRows().length).toBeGreaterThan(0);
	rightClick(bodyRows()[0].querySelector('.au-td')!);
	await page.getByRole('menuitem', { name: 'Show as code' }).click();
	await expect.poll(code).toBeTruthy();
}

/** Shows the orders and sorts them by City: a table's choice. */
async function showSortedByCity() {
	const props = $state({ doc: doc(ORDERS, { name: 'orders.json' }) });
	await render(Viewer, props);
	await expect.poll(() => bodyRows().length).toBe(2);
	await userEvent.click(heading('City').querySelector('button')!);
	await expect.poll(() => sortOf('City')).toBe('ascending');
	return props;
}

describe('the reader’s choices', () => {
	it('outlive the same document read again, as its text changes', async () => {
		const props = $state({ doc: doc(ORDERS, { name: 'orders.json' }) });
		await render(Viewer, props);
		await showAsCode();
		props.doc = doc(MORE, { name: 'orders.json' });
		await expect.poll(() => code()?.textContent).toContain('Linz');
	});

	it('start empty for another document', async () => {
		const props = $state({ doc: doc(ORDERS, { name: 'orders.json' }) });
		await render(Viewer, props);
		await showAsCode();
		props.doc = doc(MORE, { name: 'more-orders.json' });
		await expect.poll(() => bodyRows().length).toBe(3);
		expect(code()).toBeNull();
	});

	it('of a table start empty for another document of the same shape, and stay for the same one', async () => {
		const props = await showSortedByCity();
		props.doc = doc(MORE, { name: 'orders.json' });
		await expect.poll(() => bodyRows().length).toBe(3);
		expect(sortOf('City')).toBe('ascending');
		props.doc = doc(MORE, { name: 'more-orders.json' });
		await expect.poll(() => sortOf('City')).toBeNull();
	});

	it('of a table go to the document shown, when another of the same shape replaces it', async () => {
		const props = await showSortedByCity();
		props.doc = doc(MORE, { name: 'more-orders.json' });
		await expect.poll(() => sortOf('City')).toBeNull();
		await userEvent.click(heading('City').querySelector('button')!);
		await expect.poll(() => sortOf('City')).toBe('ascending');
	});

	it('once saved are the aui file’s: an edit of it afterwards takes effect at once', async () => {
		const props = await showSortedByCity();
		// Save view wrote the sort into the aui file, which the host hands back.
		const saved = {
			$: { sort: [{ by: columnKey('city'), dir: 'asc' as const }] }
		};
		props.doc = doc(ORDERS, { name: 'orders.json', auiOptions: saved });
		await expect.poll(() => sortOf('City')).toBe('ascending');
		// The reader takes it out of the file by hand.
		props.doc = doc(ORDERS, { name: 'orders.json', auiOptions: {} });
		await expect.poll(() => sortOf('City')).toBeNull();
	});
});
