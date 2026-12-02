import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import Preview from './Preview.svelte';
import { renderView } from './table-testing';
import './layout.css';

/** Shows two texts compared, as two markdown files opened together are. */
async function compare(draft: string, final: string) {
	await renderView(Preview, {
		value: { draft, final },
		auiOptions: { $: { view: 'diff', language: 'md' } },
		format: { locale: 'en-US', timeZone: 'UTC' }
	});
	await expect.poll(() => document.querySelector('.au-text-diff')).toBeTruthy();
}

/** Lists each row as its two sides' numbers and kind: `2/2 changed`, `-/3 added`. */
const rows = () => {
	const cells = [...document.querySelectorAll('.au-text-diff .rows > *')];
	const out: string[] = [];
	for (let i = 0; i < cells.length;) {
		if (cells[i].classList.contains('fold')) {
			out.push(cells[i].textContent!.trim());
			i++;
			continue;
		}
		const [ln, l, rn] = cells.slice(i, i + 4);
		const kind = [...l.classList].find((c) =>
			['same', 'removed', 'added', 'changed'].includes(c)
		);
		out.push(`${ln.textContent || '-'}/${rn.textContent || '-'} ${kind}`);
		i += 4;
	}
	return out;
};

describe('two texts compared', () => {
	it('side by side, a changed line beside its new one with the changed words marked, counts above', async () => {
		await compare(
			'# Plan\n\nPack on Friday.\nCall Ann.\n',
			'# Plan\n\nPack on Thursday.\nBook the van.\nCall Ann.\n'
		);
		await expect
			.poll(rows)
			.toEqual([
				'1/1 same',
				'2/2 same',
				'3/3 changed',
				'-/4 added',
				'4/5 same'
			]);
		const marked = () =>
			[...document.querySelectorAll('.au-text-diff .au-diff-word')].map(
				(w) => w.textContent
			);
		await expect.poll(marked).toEqual(['Friday', 'Thursday']);
		await expect.element(page.getByText('1 line removed')).toBeVisible();
		await expect.element(page.getByText('2 lines added')).toBeVisible();
		// Colored as markdown: the heading is one.
		expect(
			document.querySelector('.au-text-diff .line .au-syntax-heading')
		).toBeTruthy();
	});

	it('folds long runs of lines both have, a click away', async () => {
		const lines = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`);
		const changed = [...lines];
		changed[10] = 'line eleven';
		await compare(lines.join('\n'), changed.join('\n'));
		await expect.poll(rows).toContain('Show 7 unchanged lines');
		await page
			.getByRole('button', { name: 'Show 7 unchanged lines' })
			.first()
			.click();
		await expect.poll(() => rows()[0]).toBe('1/1 same');
	});

	it('says when the texts are the same', async () => {
		await compare('a\nb\n', 'a\nb\n');
		await expect
			.element(page.getByText('The two texts are the same.'))
			.toBeVisible();
	});
});
