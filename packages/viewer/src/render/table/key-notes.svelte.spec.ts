// What a key of a comparison means (a catalog's comment, a schema's description): on a line under
// its row among translations, else the key's tooltip, never both.
import { describe, expect, it } from 'vitest';
import { NOTE_COLUMN } from '@arbitrary-ui/core/infer/shape';
import { userEvent } from 'vitest/browser';
import { bodyRows, show, table } from '../table-testing';

const NOTE = 'Closes the window without saving.';
const catalogs = {
	en: { close: 'Close', title: 'Settings' },
	cs: { close: 'Zavřít', title: 'Nastavení' }
};
/** Finds what the key of the first row says on hover. */
const said = () =>
	bodyRows()
		.find((r) => r.matches('.au-row'))!
		.querySelector<HTMLElement>('td.pinned')!.dataset.tooltip;
const line = () => table().querySelector('.au-detail');

describe('a key’s description in a comparison', () => {
	it('is no tooltip while it shows under the row', async () => {
		await show(catalogs, { close: { description: NOTE } });
		expect(line()?.textContent).toContain(NOTE);
		expect(said()).toBeUndefined();
	});

	it('is the key’s tooltip while its line is closed', async () => {
		const close = { description: NOTE };
		await show(catalogs, { close, [NOTE_COLUMN]: { detail: 'closed' } });
		expect(said()).toBe(NOTE);
		await userEvent.click(table().querySelector('.au-detail summary')!);
		await expect.poll(said).toBeUndefined();
	});

	it('is the key’s tooltip while the descriptions are hidden', async () => {
		const close = { description: NOTE };
		await show(catalogs, { close, [NOTE_COLUMN]: { hidden: true } });
		expect(line()).toBeNull();
		expect(said()).toBe(NOTE);
	});

	it('is the key’s tooltip where the comparison shows no line of it', async () => {
		await show(
			{ staging: { close: 1, title: 2 }, production: { close: 3, title: 2 } },
			{ close: { description: NOTE } }
		);
		expect(line()).toBeNull();
		expect(said()).toBe(NOTE);
	});
});
