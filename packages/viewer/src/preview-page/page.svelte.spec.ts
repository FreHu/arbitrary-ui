import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { TextChange } from '../types';
import { heading, table } from '../render/table-testing';
import { VIEW_KEY } from '../render/views';
import { PreviewPage, type PageHost } from './page';
import { storage } from './toolbar-testing';
import '../render/layout.css';

const CSV = 'sku,price\nA-1,10\nB-2,20\nC-3,30\n';

/** Mounts a page whose host holds one text and saves by `save`; `show` shows it as a file of this name. */
function mounted({
	save = vi.fn<() => void>(),
	...more
}: Partial<PageHost> = {}) {
	const box = document.createElement('div');
	document.body.append(box);
	const store = storage();
	const preview = new PreviewPage(
		store,
		{
			colorScheme: () => 'light',
			localFile: undefined,
			filesBeside: undefined,
			linkPlaces: undefined,
			openLink: () => ({ noFiles: true }),
			showInSource: undefined,
			schemas: 'beside',
			save,
			problems: 'page',
			canEdit: undefined,
			fillsWindow: false,
			...more
		},
		{ target: box }
	);
	onTestFinished(async () => {
		await preview.destroy();
		box.remove();
	});
	const host = { text: '' };
	async function show(name: string, text: string, auiText?: string) {
		host.text = text;
		const shown = await preview.read(name, { name, text }, { auiText }, 'en');
		if (!shown?.doc) throw new Error('not read');
		return preview.show({
			id: name,
			shown,
			language: 'en',
			theme: '',
			webMedia: undefined,
			again: undefined,
			edits: {
				async write(c: TextChange) {
					const now = c.of.slice(0, c.start) + c.text + c.of.slice(c.end);
					await show(name, now, auiText);
					return undefined;
				},
				renamed: undefined,
				savesOver: false,
				asTyped: undefined
			},
			saveView: undefined,
			savesView: undefined,
			openAui: undefined
		});
	}
	return { preview, show, host, save, store };
}

/** Presses Ctrl+S; tells whether the browser was kept from its own Save. */
function pressSave() {
	const e = new KeyboardEvent('keydown', {
		key: 's',
		ctrlKey: true,
		bubbles: true,
		cancelable: true
	});
	(document.activeElement ?? document.body).dispatchEvent(e);
	return e.defaultPrevented;
}
const edit = () => page.getByRole('button', { name: t('document.edit') });
const sorted = () => table() && heading('Price').getAttribute('aria-sort');

describe('PreviewPage', () => {
	it('says above the document what an aui file says wrong, or tells the host', async () => {
		const aui = '{"price": {"lable": "Price"}}';
		const { show } = mounted();
		await show('a.csv', CSV, aui);
		await expect.element(page.getByText(/lable/)).toBeVisible();
	});

	it('leaves what an aui file says wrong to a host with a place for it', async () => {
		const problems = vi.fn();
		const { show } = mounted({ problems });
		await show('a.csv', CSV, '{"price": {"lable": "Price"}}');
		await expect.poll(() => table()).toBeTruthy();
		expect(problems).toHaveBeenLastCalledWith([
			expect.objectContaining({ name: 'a.aui.json' })
		]);
		expect(document.body.textContent).not.toContain('lable');
	});

	it('keeps the view of a file as it changes, and gives another file a viewer of its own', async () => {
		const { show } = mounted();
		expect(await show('a.csv', CSV)).toBe(true);
		await expect.poll(() => table()).toBeTruthy();
		const plain = sorted();
		heading('Price').querySelector('button')!.click();
		await expect.poll(sorted).not.toBe(plain);
		const chosen = sorted();
		expect(await show('a.csv', `${CSV}D-4,40\n`)).toBe(false);
		await expect.element(page.getByText('D-4')).toBeVisible();
		expect(sorted()).toBe(chosen);
		expect(await show('b.csv', CSV)).toBe(true);
		await expect.poll(sorted).toBe(plain);
	});

	it('opens a markdown file as its page, whatever view is kept for data, and its structure lists its files', async () => {
		const { show, store } = mounted();
		await show('a.csv', CSV);
		const picker = page.getByRole('combobox', { name: t('common.showAs') });
		await picker.selectOptions(t('app.paneOutline'));
		await expect.poll(() => table()).toBeNull();
		await show('a.md', '# Title\n\n[Some words](b.csv).\n');
		await expect
			.element(page.getByRole('heading', { name: 'Title' }))
			.toBeVisible();
		await expect.element(picker).toHaveValue('preview');
		await picker.selectOptions(t('common.structure'));
		await expect
			.element(page.getByRole('link', { name: 'b.csv' }))
			.toBeVisible();
		await show('c.md', '# Another\n');
		await expect
			.element(page.getByRole('heading', { name: 'Another' }))
			.toBeVisible();
		await show('b.csv', CSV);
		await expect.element(picker).toHaveValue('outline');
		expect(store.values.get(VIEW_KEY)).toBe('outline');
	});

	it('goes from a fenced block’s name in the structure to the block in the page', async () => {
		const { show } = mounted();
		await show(
			'a.md',
			`${'Some words.\n\n'.repeat(80)}\`\`\`csv #late\nname\nDora\n\`\`\`\n`
		);
		const picker = page.getByRole('combobox', { name: t('common.showAs') });
		await picker.selectOptions(t('common.structure'));
		await page.getByRole('button', { name: 'late', exact: true }).click();
		await expect.element(picker).toHaveValue('preview');
		await expect.element(page.getByText('Dora')).toBeInViewport();
	});

	it('Ctrl+S has a host that holds the changes save them, what is typed among them', async () => {
		const { show, host, save } = mounted();
		await show('a.csv', CSV);
		await expect.poll(() => table()).toBeTruthy();
		// Never the browser's own Save, which would save the page.
		expect(pressSave()).toBe(true);
		expect(save).not.toHaveBeenCalled();
		await edit().click();
		await userEvent.click(
			table().querySelectorAll('tbody .au-td[data-key="price"]')[1]
		);
		await expect
			.poll(() => document.activeElement?.closest('.au-td'))
			.toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}25');
		expect(pressSave()).toBe(true);
		await expect
			.poll(() => vi.mocked(save as () => void))
			.toHaveBeenCalledOnce();
		expect(host.text).toBe(CSV.replace('20', '25'));
	});

	it('leaves Ctrl+S to a host that saves by itself', async () => {
		const { show } = mounted({ save: 'host' });
		await show('a.csv', CSV);
		await expect.poll(() => table()).toBeTruthy();
		expect(pressSave()).toBe(false);
	});

	it('shows the newest of two reads', async () => {
		const { preview } = mounted();
		const read = (text: string) =>
			preview.read('a.csv', { name: 'a.csv', text }, {}, 'en');
		const [first, second] = await Promise.all([read(CSV), read('a\n1\n')]);
		expect(first).toBeUndefined();
		expect(second?.doc?.text).toBe('a\n1\n');
	});
});
