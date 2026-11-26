import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import ChangelogButton from './ChangelogButton.svelte';
import { parseChangelog } from './changelog';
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

const button = () =>
	page.getByRole('button', {
		name: new RegExp(
			t('changelog.open', { version: '0.10.0' }).replaceAll('.', '\\.')
		)
	});
const dialog = () => page.getByRole('dialog', { name: t('changelog.title') });

beforeEach(() => localStorage.clear());

describe('the version in the status bar', () => {
	it('shows no dot on a first visit, and remembers the newest version as seen', async () => {
		await render(ChangelogButton, { entries });
		await expect
			.element(button())
			.toHaveAccessibleName(t('changelog.open', { version: '0.10.0' }));
		expect(localStorage.getItem(SEEN)).toBe('0.10.0');
	});

	it('dots the button for changes newer than the last look, and opening clears it', async () => {
		localStorage.setItem(SEEN, '0.9.0');
		await render(ChangelogButton, { entries });
		await expect
			.element(button())
			.toHaveAccessibleName(t('changelog.openNew', { version: '0.10.0' }));

		await button().click();
		await expect.element(dialog()).toBeVisible();
		// The two entries since the last look are marked; the one before is not.
		await expect
			.element(page.getByText(t('changelog.newBadge'), { exact: true }))
			.toHaveLength(2);
		expect(localStorage.getItem(SEEN)).toBe('0.10.0');
		await expect
			.element(button())
			.toHaveAccessibleName(t('changelog.open', { version: '0.10.0' }));
	});

	it('lists every change in the dialog, links out, and closes from its button', async () => {
		localStorage.setItem(SEEN, '0.10.0');
		await render(ChangelogButton, { entries });
		await button().click();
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
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('takes a date kept from before versions as a first visit', async () => {
		localStorage.setItem(SEEN, '2026-11-15');
		await render(ChangelogButton, { entries });
		await expect
			.element(button())
			.toHaveAccessibleName(t('changelog.open', { version: '0.10.0' }));
		expect(localStorage.getItem(SEEN)).toBe('0.10.0');
	});

	it('is absent without a change to show', async () => {
		await render(ChangelogButton, { entries: [] });
		await expect.element(button()).not.toBeInTheDocument();
	});
});
