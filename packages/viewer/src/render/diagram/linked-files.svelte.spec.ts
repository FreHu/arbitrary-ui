// The structure of a markdown file: the files it shows and links to.
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { LinkPlace } from '@arbitrary-ui/core/input/follow-link';
import type { ComponentProps } from 'svelte';
import MarkdownStructure from './MarkdownStructure.svelte';
import '../layout.css';

const DOC =
	'![M](map.png) [m](method.md) [old](old.csv) [w](https://x.example/a)\n\n```csv\na,b\n1,2\n```\n';
const METHOD = '[r](report.md) [rates](rates.json)';
const FILES = ['report.md', 'map.png', 'method.md', 'rates.json'];

const beside = {
	linkPlaces: (hrefs: readonly string[]) =>
		Promise.resolve(
			hrefs.map((href): LinkPlace => {
				const path = href.replace(/^\//, '');
				return { kind: FILES.includes(path) ? 'file' : 'missing', path };
			})
		),
	localFile: () => Promise.resolve(new Blob([METHOD]))
};
const show = (more: Partial<ComponentProps<typeof MarkdownStructure>> = {}) =>
	render(MarkdownStructure, {
		doc: parseMarkdown(DOC),
		name: 'report.md',
		settings: { auiOptions: {}, format: { locale: 'en' } },
		...more
	});
const lines = () =>
	[...document.querySelectorAll('.au-linked li')].map((l) =>
		l.textContent?.replace(/\s+/g, ' ').trim()
	);
const focused = () =>
	document.activeElement?.textContent?.replace(/\s+/g, ' ').trim();

describe('the list of the files a markdown file shows and links to', () => {
	it('names them where the host can’t say which are there, with nothing of how the text is made up', async () => {
		await show();
		await expect
			.poll(lines)
			.toEqual([
				t('linked.shown', { n: '1' }),
				'map.png',
				t('linked.linked', { n: '2' }),
				'method.md',
				'old.csv',
				t('linked.web', { count: 1, n: '1' })
			]);
		expect(document.body.textContent).not.toMatch(/block|markup|\$/);
		expect(
			page.getByRole('treeitem', { expanded: false }).elements()
		).toHaveLength(1);
	});

	it('opens a linked document in place, and a file through the host', async () => {
		const openLink = vi.fn(() => ({ missing: true as const }));
		await show({ ...beside, openLink });
		await expect.poll(() => lines()[0]).toBe(t('linked.missing', { n: '1' }));
		await page
			.getByRole('button', { name: t('linked.open', { file: 'method.md' }) })
			.click();
		await expect
			.poll(() => lines().slice(5, 8))
			.toEqual(['method.md', `report.md ${t('linked.isThis')}`, 'rates.json']);
		await page.getByRole('link', { name: 'rates.json' }).click();
		expect(openLink).toHaveBeenLastCalledWith('/rates.json', { beside: false });
		await expect
			.element(page.getByText(t('link.missing', { file: '/rates.json' })))
			.toBeVisible();
	});

	it('takes a file tree’s keys', async () => {
		const openLink = vi.fn(() => ({ opened: true as const }));
		await show({ ...beside, openLink });
		await expect.poll(() => lines()[0]).toBe(t('linked.missing', { n: '1' }));
		document.querySelector<HTMLElement>('.au-linked [tabindex="0"]')!.focus();
		await expect.poll(focused).toBe('old.csv');
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		await expect.poll(focused).toBe('method.md');
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(lines).toContain('rates.json');
		await userEvent.keyboard('{ArrowRight}{ArrowDown}');
		await expect.poll(focused).toBe('rates.json');
		await userEvent.keyboard('{Enter}');
		expect(openLink).toHaveBeenLastCalledWith('/rates.json', { beside: false });
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(focused).toBe('method.md');
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(lines).not.toContain('rates.json');
	});

	it('marks the names its search finds, and goes to them', async () => {
		await show();
		await page.getByRole('searchbox').fill('.csv');
		await expect
			.poll(() => document.querySelector('.au-linked .current')?.textContent)
			.toContain('old.csv');
	});
});
