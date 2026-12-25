import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { schemaFile } from '@arbitrary-ui/core/infer/schema/schema-file';
import SchemaMadeBar from './SchemaMadeBar.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const rows = Array.from({ length: 1000 }, (_, i) => ({
	status: ['paid', 'shipped'][i % 2]
}));
rows[7].status = 'shiped';

describe('the bar after Export made a schema', () => {
	it('says where it went and lists the values it leaves out, each shown in the editor on a click', async () => {
		const revealed: Path[] = [];
		await render(SchemaMadeBar, {
			made: {
				...schemaFile(rows),
				name: 'orders.schema.json',
				went: 'beside'
			},
			onreveal: (path: Path) => revealed.push(path),
			ondismiss: () => {}
		});
		await expect
			.element(page.getByText(/Wrote “orders\.schema\.json” beside the data/))
			.toBeVisible();
		await expect
			.element(page.getByText('1 value looks like a mistake', { exact: false }))
			.toBeVisible();
		await page.getByRole('button', { name: '$[7].status' }).click();
		expect(revealed).toEqual([[7, 'status']]);
	});

	it('counts a value that breaks two rules once', async () => {
		const breaks = ['too short', 'no digits'].map((text) => ({
			at: [0],
			path: '$[0]',
			text
		}));
		await render(SchemaMadeBar, {
			made: { breaks, more: 0, name: 'data.schema.json', went: 'tab' },
			onreveal: () => {},
			ondismiss: () => {}
		});
		await expect
			.element(page.getByText('1 value looks like a mistake', { exact: false }))
			.toBeVisible();
	});

	it('made in the Schema tab, lists only the values it leaves out: the tab shows the rest', async () => {
		await render(SchemaMadeBar, {
			made: {
				...schemaFile(rows),
				name: 'orders.schema.json',
				went: 'tab'
			},
			onreveal: () => {},
			ondismiss: () => {}
		});
		await expect
			.element(page.getByText('1 value looks like a mistake', { exact: false }))
			.toBeVisible();
		expect(
			page.getByText(/orders\.schema\.json|Schema tab/).query()
		).toBeNull();
	});

	it('says a downloaded one goes beside the data, and lists nothing when nothing breaks it', async () => {
		await render(SchemaMadeBar, {
			made: {
				...schemaFile([{ id: 1 }, { id: 2 }]),
				name: 'data.schema.json',
				went: 'downloads'
			},
			onreveal: () => {},
			ondismiss: () => {}
		});
		await expect
			.element(page.getByText(/Saved “data\.schema\.json” to your downloads/))
			.toBeVisible();
		expect(page.getByText('mistake', { exact: false }).elements()).toEqual([]);
	});
});
