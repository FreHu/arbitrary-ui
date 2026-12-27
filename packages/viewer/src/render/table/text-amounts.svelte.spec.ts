// The filter of a column of durations written as text (`PT45M`): it keeps the items in its range, and says the
// limits as the cells read.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { heading, renderOnce, show, table } from '../table-testing';

const steps = [5, 45, 90, 120].map((m, id) => ({ id, took: `PT${m}M` }));
const shown = () =>
	[...table().querySelectorAll('tbody td[data-key="took"]')].map((td) =>
		td.textContent?.trim()
	);

describe('filtering durations written as text', () => {
	renderOnce(() => show(steps));

	it('a range keeps what lies in it, and its chip reads as the cells do', async () => {
		await userEvent.click(heading('Took').querySelector('.au-th-filter')!);
		const dialog = page.getByRole('dialog', {
			name: t('filter.title', { column: 'Took' })
		});
		await userEvent.fill(
			dialog.getByRole('textbox', { name: t('filter.atLeast') }),
			'3600000'
		);
		await userEvent.keyboard('{Enter}');
		await expect.poll(shown).toEqual(['1.5 h', '2 h']);
		await expect.poll(() => document.body.textContent).toContain('≥ 1 h');
	});
});
