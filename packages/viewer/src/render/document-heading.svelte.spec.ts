// The document's heading (the `heading` option), changed where it shows and kept as Save view keeps
// any other choice.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { ViewChoices } from '../document/view-choices.svelte';
import Preview from './Preview.svelte';
import { renderView, show } from './table-testing';

const rows = [
	{ sku: 'A-1', price: 10 },
	{ sku: 'B-2', price: 20 }
];
const field = () =>
	page.getByRole('textbox', { name: t('document.headingLabel') });
const title = (name: string) =>
	page.getByRole('heading', { level: 1, name, exact: true });

/** Shows `rows` under `heading`, as a host that saves the view; returns the edits it would save. */
async function headed(heading?: string) {
	let edits: AuiEdit[] = [];
	const choices = new ViewChoices();
	await show(rows, { $: { heading } }, undefined, {
		onviewedits: (e) => (edits = e),
		choices
	});
	return { edits: () => edits, choices };
}

describe('the document’s heading', () => {
	it('is a heading a click opens as a field; Enter keeps what is typed', async () => {
		const { edits } = await headed('Stock');
		await userEvent.click(title('Stock').getByRole('button'));
		await userEvent.fill(field(), 'Stock in March');
		await userEvent.keyboard('{Enter}');
		await expect.element(title('Stock in March')).toBeVisible();
		await expect
			.poll(edits)
			.toEqual([{ pattern: '$', option: 'heading', value: 'Stock in March' }]);
		await expect
			.element(title('Stock in March').getByRole('button'))
			.toHaveFocus();
	});

	it('on several lines, opens as a field that breaks them where it did', async () => {
		await headed(
			'What the shelf holds, counted by hand each month. '.repeat(6)
		);
		await page.viewport(500, 800);
		const heading = () => document.querySelector('.au-heading')!;
		const before = heading().getBoundingClientRect().height;
		await userEvent.click(page.getByRole('heading').getByRole('button'));
		await expect.element(field()).toBeVisible();
		const el = field().element();
		expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight);
		expect(
			Math.abs(heading().getBoundingClientRect().height - before)
		).toBeLessThanOrEqual(1);
	});

	it('F2 opens it from the keyboard, Esc drops what was typed', async () => {
		const { edits } = await headed('Stock');
		(title('Stock').getByRole('button').element() as HTMLElement).focus();
		await userEvent.keyboard('{F2}');
		await userEvent.fill(field(), 'Other');
		await userEvent.keyboard('{Escape}');
		await expect.element(title('Stock')).toBeVisible();
		expect(edits()).toEqual([]);
	});

	it('emptied, goes away, also from the file', async () => {
		const { edits } = await headed('Stock');
		await userEvent.click(title('Stock').getByRole('button'));
		await userEvent.fill(field(), '');
		await userEvent.keyboard('{Enter}');
		await expect.element(title('Stock')).not.toBeInTheDocument();
		await expect
			.poll(edits)
			.toEqual([{ pattern: '$', option: 'heading', value: undefined }]);
	});

	it('a document without one gets it from the host’s menu, and has none again once emptied', async () => {
		const { edits, choices } = await headed();
		expect(document.querySelector('.au-heading')).toBeNull();
		choices.editHeading!();
		await userEvent.fill(field(), 'Stock');
		await userEvent.keyboard('{Enter}');
		await userEvent.click(title('Stock').getByRole('button'));
		await userEvent.fill(field(), '');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => document.querySelector('.au-heading')).toBeNull();
		expect(edits()).toEqual([]);
	});

	it('is plain text where the host keeps no changes to the view', async () => {
		await show(rows, { $: { heading: 'Stock' } });
		await expect.element(title('Stock')).toBeVisible();
		expect(document.querySelector('.au-heading button')).toBeNull();
	});

	it('stands above a markdown file’s own title, and is changed there too', async () => {
		let edits: AuiEdit[] = [];
		await renderView(Preview, {
			value: parseMarkdown('# Notes\n\nText.'),
			auiOptions: { $: { heading: 'Report' } },
			onviewedits: (e: AuiEdit[]) => (edits = e)
		});
		await expect.element(title('Notes')).toBeVisible();
		await userEvent.click(title('Report').getByRole('button'));
		await userEvent.fill(field(), 'Q3');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => edits)
			.toEqual([{ pattern: '$', option: 'heading', value: 'Q3' }]);
	});
});
