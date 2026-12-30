// A markdown file with a mask is edited around what the mask hides, and never gets the mask for its value.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../render/layout.css';
import { rightClick } from '../render/table-testing';
import { editing } from './value-edits-testing';

beforeAll(() => import('../render/markdown/live-markdown'));

const MD = `---
owner: Ann
mail: ann@a.b
---

# Orders

Write to ann@a.b first.

| who | mail | sum |
| --- | --- | --- |
| Ann | ann@a.b | 10 |
| Bob | bob@a.b | 20 |

\`\`\`json #team
[{"name": "Ann", "mail": "ann@a.b"}, {"name": "Bob", "mail": "bob@a.b"}]
\`\`\`

Done.
`;
/** Masks the mails of the table and of the block, not the front matter's. */
const MASK: AuiOptions = {
	'$.blocks[1].rows[].mail': { mask: 'redact' },
	'$.blocks[2].value[].mail': { mask: 'redact' }
};
const show = (auiOptions: AuiOptions = MASK) =>
	editing(MD, 'orders.md', true, { auiOptions });

const said = () =>
	[...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent;
const prose = () =>
	document.querySelector<HTMLElement>('.au-prose-field .cm-content');
const field = () => document.querySelector<HTMLInputElement>('.rename .field');
/** Finds a cell of table `n`: the file's own is 0, the block's 1. */
const cell = (n: number, key: string, row = 0) =>
	[...document.querySelectorAll('.au-table')][n]?.querySelectorAll<HTMLElement>(
		`.au-td[data-key="${key}"]`
	)[row];
async function open(at: () => HTMLElement | undefined | null) {
	await expect.poll(at).toBeTruthy();
	await userEvent.click(at()!);
}
const menuItem = (name: string) =>
	page
		.getByRole('menuitemradio', { name })
		.or(page.getByRole('menuitem', { name }));

describe('a markdown file with a mask', () => {
	it('opens a paragraph as written, the value it shares with a masked field too', async () => {
		const { host } = show();
		await open(() =>
			[...document.querySelectorAll('p')].find((p) =>
				p.textContent.startsWith('Write')
			)
		);
		await expect
			.poll(() => prose()?.textContent)
			.toBe('Write to ann@a.b first.');
		await userEvent.keyboard('{Control>}{End}{/Control} Now.{Escape}');
		await expect
			.poll(() => host.text)
			.toBe(MD.replace('first.', 'first. Now.'));
	});

	it.each([
		[0, 'who', '| Ann |', '| Eva |'],
		[1, 'name', '"name": "Ann"', '"name": "Eva"']
	])(
		'changes a cell beside a masked one, which says why it stays (%i)',
		async (n, key, was, now) => {
			const { host } = show();
			await open(() => cell(n, 'mail'));
			await expect.poll(said).toBe(t('value.editMasked'));
			expect(field()).toBeNull();
			await open(() => cell(n, key));
			await expect.poll(field).toBeTruthy();
			await userEvent.fill(field()!, 'Eva');
			await userEvent.keyboard('{Enter}');
			await expect.poll(() => host.text).toBe(MD.replace(was, now));
		}
	);

	it('renames a column, the masked one too', async () => {
		const { host } = show();
		await expect.poll(() => cell(0, 'mail')).toBeTruthy();
		rightClick(cell(0, 'mail'));
		await menuItem(t('table.renameColumn')).click();
		await expect.poll(field).toBeTruthy();
		await userEvent.fill(field()!, 'post');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe(MD.replace('| who | mail |', '| who | post |'));
	});

	it('adds an item and deletes one', async () => {
		const { host } = show();
		await page
			.getByRole('button', { name: t('table.addItem') })
			.first()
			.click();
		await expect.poll(field).toBeTruthy();
		await userEvent.fill(field()!, 'Cid');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toContain('| Cid |');
		expect(host.text.replace(/\| Cid \|.*\n/, '')).toBe(MD);
		await userEvent.keyboard('{Escape}');
		const added = host.text;
		await expect.poll(() => cell(0, 'who', 1)).toBeTruthy();
		rightClick(cell(0, 'who', 1));
		await menuItem(t('table.deleteItem')).click();
		await expect
			.poll(() => host.text)
			.toBe(added.replace('| Bob | bob@a.b | 20 |\n', ''));
		rightClick(cell(1, 'name', 0));
		await menuItem(t('table.deleteItem')).click();
		await expect
			.poll(() => host.text)
			.toContain('[{"name": "Bob", "mail": "bob@a.b"}]');
		expect(host.text).not.toContain('•');
	});

	it('names its blocks', async () => {
		show();
		await expect
			.poll(
				() =>
					document.querySelector<HTMLInputElement>('.quiet-field.name input')
						?.value
			)
			.toBe('team');
	});

	it('opens front matter that no mask reaches, whole', async () => {
		show();
		await open(() => document.querySelector<HTMLElement>('.front'));
		await expect.poll(() => prose()?.textContent).toContain('ann@a.b');
	});

	it('keeps front matter closed that holds a masked value, and says so', async () => {
		show({ '$.frontMatter.mail': { mask: 'redact' } });
		await open(() =>
			document.querySelector<HTMLElement>('[data-change="owner"], dd')
		);
		await expect.poll(said).toBe(t('value.frontMatterEditMasked'));
		expect(prose()).toBeNull();
	});

	it('keeps a text block closed that is masked itself, and says so', async () => {
		show({ '$.blocks[3]': { mask: 'redact' } });
		const last = () =>
			[...document.querySelectorAll<HTMLElement>('.au-markdown p')].at(-1);
		await expect.poll(() => last()?.textContent).toContain('•');
		await userEvent.click(last()!);
		await expect.poll(said).toBe(t('value.editMasked'));
		expect(prose()).toBeNull();
	});
});
