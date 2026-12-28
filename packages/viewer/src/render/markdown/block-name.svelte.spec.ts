// Naming a markdown file's block of data where another has the name: options reach only the first of a name.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '../layout.css';
import { editing } from '../../document/value-edits-testing';

const fence = (name: string) =>
	`\`\`\`csv #${name}\nmonth,total\nJan,10\n\`\`\`\n`;
const TWO = `# Report\n\n${fence('sales')}\n${fence('costs')}`;
const names = () =>
	page.getByRole('textbox', { name: t('common.name'), exact: true });
const said = () =>
	document.querySelector('.au-markdown-data [role=alert]')?.textContent?.trim();
const taken = (name: string) => t('value.markdownBlockNameTaken', { name });

/** Shows `text`, types `to` over the `n`th block's name, and lists the renames the host hears of. */
async function typed(text: string, n: number, to: string, more = {}) {
	const renames: string[] = [];
	const shown = editing(text, 'report.md', true, {
		renamed: (r) => renames.push(`${r.from} → ${r.to}`),
		...more
	});
	await expect.element(names().nth(n)).toBeVisible();
	await userEvent.fill(names().nth(n), to);
	return { ...shown, renames };
}

describe('a block’s name another block has', () => {
	it.each(['{Enter}', '{Tab}', 'a click'])(
		'is refused on %s: the field stays open and says why',
		async (how) => {
			const { host, changes, renames } = await typed(TWO, 1, 'sales');
			if (how === 'a click') await userEvent.click(page.getByText('Report'));
			else await userEvent.keyboard(how);
			await expect.poll(said).toBe(taken('sales'));
			await expect.element(names().nth(1)).toHaveFocus();
			await expect.element(names().nth(1)).toHaveValue('sales');
			expect(changes).toEqual([]);
			await userEvent.fill(names().nth(1), 'spending');
			expect(said()).toBeUndefined();
			await userEvent.keyboard('{Enter}');
			await expect.poll(() => host.text).toBe(TWO.replace('costs', 'spending'));
			expect(renames).toEqual(['costs → spending']);
		}
	);

	it('goes back to its own on Esc', async () => {
		const { host } = await typed(TWO, 1, 'sales');
		await userEvent.keyboard('{Enter}');
		await expect.poll(said).toBe(taken('sales'));
		await userEvent.keyboard('{Escape}');
		await expect.element(names().nth(1)).toHaveValue('costs');
		expect(said()).toBeUndefined();
		await expect.element(names().nth(1)).not.toHaveFocus();
		expect(host.text).toBe(TWO);
	});

	it('is refused where an embedded file has it', async () => {
		const text = `${fence('costs')}\n[Stock](stock.csv "embed")\n`;
		const { host } = await typed(text, 0, 'stock', {
			localFile: () => Promise.resolve(new Blob(['a,b\n1,2\n']))
		});
		await userEvent.keyboard('{Enter}');
		await expect.poll(said).toBe(taken('stock'));
		expect(host.text).toBe(text);
	});

	it('is another one in other letter case', async () => {
		const { host } = await typed(TWO, 1, 'Sales');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toBe(TWO.replace('costs', 'Sales'));
	});

	it.each([
		[0, ['sales → orders']],
		// The options are the first block's, and stay with it.
		[1, []]
	])(
		'can be given up by either of two that have it (%s)',
		async (n, follows) => {
			const twice = TWO.replace('costs', 'sales');
			const { host, renames } = await typed(twice, n, 'orders');
			await userEvent.keyboard('{Enter}');
			const parts = twice.split('#sales');
			await expect
				.poll(() => host.text)
				.toBe(
					n === 0
						? `${parts[0]}#orders${parts[1]}#sales${parts[2]}`
						: `${parts[0]}#sales${parts[1]}#orders${parts[2]}`
				);
			expect(renames).toEqual(follows);
		}
	);
});
