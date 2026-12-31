// A column that first fills far down the table is offered what any column is: its menu's lines and the
// graph's ends are judged by the rows that fill it.
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	heading,
	openHeadingMenu,
	openPanelGroup,
	openSettings,
	panelChoices,
	settingsPanel,
	show,
	showReporting
} from '../table-testing';

/** Builds `count` numbered rows, each with what `from` gives it from row `at` on. */
const late = (
	count: number,
	at: number,
	from: (i: number) => Record<string, unknown>
) =>
	Array.from({ length: count }, (_, id) => ({
		id,
		...(id >= at && from(id))
	}));

describe('a column that first fills far down the table', () => {
	it('shows its number lists as sparklines', async () => {
		await showReporting(late(160, 120, () => ({ trend: [1, 3, 2, 5, 4] })));
		await openSettings(heading('Trend'));
		expect(settingsPanel()!.textContent).toContain(t('menu.showAsSparkline'));
	});

	it('gets a value of its own as the example of its formats', async () => {
		await showReporting(late(100, 60, () => ({ price: 1234.5 })));
		await openSettings(heading('Price'));
		await openPanelGroup(t('menu.number'));
		// Each choice's tooltip shows the column's value so.
		const tips = [...settingsPanel()!.querySelectorAll('button')].map(
			(b) => b.title
		);
		expect(tips).toContain('1,234.50');
	});

	it('gets a value of its own as the example of its masks', async () => {
		await showReporting(late(100, 60, () => ({ email: 'ann@example.com' })));
		await openSettings(heading('Email'));
		await openPanelGroup(t('menu.mask'));
		expect(panelChoices().join()).toContain('ann@example.com');
	});

	it('offers the week by weekday and hour', async () => {
		await show(
			late(3000, 2050, (i) => ({
				at: `2026-12-0${(i % 7) + 1}T1${i % 9}:30:00Z`
			}))
		);
		expect((await openHeadingMenu('At')).join()).toContain(t('menu.weekHours'));
	});

	it('can be an end of the graph', async () => {
		const towns = ['Brno', 'Graz', 'Linz', 'Oslo'];
		await showReporting(
			late(3000, 0, (i) => ({
				origin: towns[i % 4],
				destination: towns[(i + 1) % 4],
				...(i >= 2050 && { stop: towns[(i + 2) % 4] })
			})),
			'{"$": {"view": "graph", "from": "origin", "to": "destination"}}'
		);
		const to = page.getByRole('combobox', { name: t('chart.graphTo') });
		await expect
			.poll(() =>
				[...(to.element() as HTMLSelectElement).options].map((o) => o.text)
			)
			.toContain('Stop');
	});
});
