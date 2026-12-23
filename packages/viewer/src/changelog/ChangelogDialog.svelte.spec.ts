import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import ChangelogDialog from './ChangelogDialog.svelte';
import { parseChangelog } from '@arbitrary-ui/core/changelog/changelog';
import '../render/layout.css';

const entries = parseChangelog(`
## [0.10.0] - 2026-11-17
- Pie charts sort their slices.

## [0.9.1] - 2026-11-16
- Markdown shows [callouts](https://example.com/callouts).

## [0.9.0] - 2026-11-15
- Formulas draw.
`);

const dialog = () => page.getByRole('dialog', { name: t('changelog.title') });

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

		await page.getByRole('button', { name: t('common.close') }).click();
		await expect.poll(() => closed).toBe(1);
	});

	it('shifts part and subsection headings below h3 while keeping fenced code blocks literal', async () => {
		const rich = parseChangelog(`
## [0.11.0] - 2026-11-20

Highlights for this release.

### Everywhere

#### Tables

- Filter ranges accept open bounds.

\`\`\`markdown
### Literal h3 in fence
#### Literal h4 in fence
\`\`\`
`);
		await render(ChangelogDialog, {
			entries: rich,
			since: null,
			onclose: () => {}
		});
		await expect
			.element(page.getByRole('heading', { level: 4, name: 'Everywhere' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('heading', { level: 5, name: 'Tables' }))
			.toBeVisible();
		await expect
			.element(page.getByText('Highlights for this release.'))
			.toBeVisible();
		await expect
			.element(page.getByRole('heading', { name: 'Literal h3 in fence' }))
			.not.toBeInTheDocument();
		await expect
			.element(page.getByRole('heading', { name: 'Literal h4 in fence' }))
			.not.toBeInTheDocument();
		expect(document.querySelector('pre code')?.textContent).toContain(
			'### Literal h3 in fence\n#### Literal h4 in fence'
		);
	});
});
