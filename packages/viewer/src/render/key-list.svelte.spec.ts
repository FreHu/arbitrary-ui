import { describe, expect, it, onTestFinished } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import './layout.css';
import { viewerDoc as doc } from '../document/doc-testing';
import type { ViewerDoc } from '../types';
import Viewer from '../Viewer.svelte';
import { capsOf, chordText } from './key-list';

const ORDERS = '[{"id":1,"name":"a"},{"id":2,"name":"b"}]';
const list = () => document.querySelector<HTMLDialogElement>('dialog.au-keys');
const firstGroup = () => list()?.querySelector('section h3')?.textContent;

describe('the list of keys', () => {
	it('shows Ctrl as ⌘ and Alt as ⌥ on a Mac, and a chord as its keys', () => {
		expect(capsOf('Ctrl+Shift+C', false)).toEqual(['Ctrl', 'Shift', 'C']);
		expect(capsOf('Ctrl+C', true)).toEqual(['⌘', 'C']);
		expect(chordText('Alt+1', false)).toBe('Alt+1');
		expect(chordText('Alt+1', true)).toBe('⌥1');
	});

	it('opens on ? where the viewer fills the window, the table’s keys first; Esc puts focus back', async () => {
		await render(Viewer, {
			doc: doc(ORDERS, { name: 'data.json' }),
			host: { fillsWindow: true, showInSource: () => {} }
		});
		const grid = await expect
			.poll(() => document.querySelector<HTMLElement>('.au-table[tabindex]'))
			.toBeTruthy();
		void grid;
		const table = document.querySelector<HTMLElement>('.au-table[tabindex]')!;
		table.focus();
		await userEvent.keyboard('?');
		await expect.poll(() => list()?.open).toBe(true);
		expect(firstGroup()).toContain(t('common.tables'));
		// The host shows a value in its text, so Alt+Enter is listed.
		expect(list()!.textContent).toContain(t('keys.showInText'));
		await userEvent.keyboard('{Escape}');
		await expect.poll(list).toBeNull();
		expect(document.activeElement).toBe(table);
	});

	/** Shows `d` filling the window, and opens the list of keys from its table. */
	async function keysFrom(d: ViewerDoc) {
		await render(Viewer, { doc: d, host: { fillsWindow: true } });
		const table = await expect
			.poll(() => document.querySelector<HTMLElement>('.au-table[tabindex]'))
			.toBeTruthy();
		void table;
		document.querySelector<HTMLElement>('.au-table[tabindex]')!.focus();
		await userEvent.keyboard('?');
		await expect.poll(() => list()?.open).toBe(true);
		onTestFinished(() => list()?.close());
	}

	it('lists the keys that change values where the host writes them, first in a table being changed', async () => {
		await keysFrom(
			doc('sku,price\nA-1,10\nB-2,20\n', {
				name: 'stock.csv',
				editing: true,
				writeText: () => Promise.resolve(undefined)
			})
		);
		expect(firstGroup()).toContain(t('keys.edit'));
		expect(list()!.textContent).toContain(t('keys.editUndo'));
	});

	it('lists no keys that change values where the host doesn’t write them', async () => {
		await keysFrom(doc(ORDERS, { name: 'data.json' }));
		expect(firstGroup()).toContain(t('common.tables'));
		expect(list()!.textContent).not.toContain(t('keys.edit'));
	});

	it('leaves ? to the page where the viewer is one part of it', async () => {
		await render(Viewer, { doc: doc(ORDERS, { name: 'data.json' }) });
		await expect
			.poll(() => document.querySelector('.au-table[tabindex]'))
			.toBeTruthy();
		document.querySelector<HTMLElement>('.au-table[tabindex]')!.focus();
		await userEvent.keyboard('?');
		expect(list()).toBeNull();
	});
});
