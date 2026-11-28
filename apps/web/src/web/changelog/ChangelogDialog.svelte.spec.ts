import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import ChangelogDialog from './ChangelogDialog.svelte';
import { parseChangelog } from './changelog';
import { ChangelogSeen } from './changelog-seen.svelte.ts';
import '@arbitrary-ui/viewer/render/layout.css';

const entries = parseChangelog(`
## [0.10.0] - 2026-11-17
- Pie charts sort their slices.

## [0.9.1] - 2026-11-16
- Markdown shows [callouts](https://example.com/callouts).

## [0.9.0] - 2026-11-15
- Formulas draw.
`);

const SEEN = 'arbitrary-ui:changelog-seen';
const dialog = () => page.getByRole('dialog', { name: t('changelog.title') });

beforeEach(() => localStorage.clear());

describe('what this browser has seen of the changelog', () => {
	it('marks nothing new on a first visit, and keeps the newest version as seen', () => {
		expect(new ChangelogSeen(entries).unseen).toBe(false);
		expect(localStorage.getItem(SEEN)).toBe('0.10.0');
	});

	it('says changes came since the last look, and opening clears it', () => {
		localStorage.setItem(SEEN, '0.9.0');
		const seen = new ChangelogSeen(entries);
		expect(seen.unseen).toBe(true);
		expect(seen.open()).toBe('0.9.0');
		expect(seen.unseen).toBe(false);
		expect(localStorage.getItem(SEEN)).toBe('0.10.0');
	});
});

describe('the What’s new dialog', () => {
	it('marks the versions since the last look as new, and only those', async () => {
		await render(ChangelogDialog, {
			entries,
			since: '0.9.0',
			onclose: () => {}
		});
		await expect.element(dialog()).toBeVisible();
		await expect
			.element(page.getByText(t('changelog.newBadge'), { exact: true }))
			.toHaveLength(2);
	});

	it('lists every change, links out, and closes from its button', async () => {
		let closed = 0;
		await render(ChangelogDialog, {
			entries,
			since: null,
			onclose: () => closed++
		});
		await expect
			.element(page.getByText('Pie charts sort their slices.'))
			.toBeVisible();
		await expect.element(page.getByText('Formulas draw.')).toBeVisible();
		await expect
			.element(page.getByText(t('changelog.newBadge'), { exact: true }))
			.not.toBeInTheDocument();
		const link = page.getByRole('link', { name: 'callouts' });
		await expect.element(link).toHaveAttribute('target', '_blank');
		await expect.element(link).toHaveAttribute('rel', 'noreferrer noopener');

		await page.getByRole('button', { name: t('changelog.close') }).click();
		await expect.poll(() => closed).toBe(1);
	});
});
