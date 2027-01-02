// The structure of a markdown file: the files it shows and links to.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { LinkPlace } from '@arbitrary-ui/core/input/follow-link';
import type { ComponentProps } from 'svelte';
import { rightClick } from '../table-testing';
import { PICKS, pagePicks } from '../picks.svelte.ts';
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
async function show(
	more: Partial<ComponentProps<typeof MarkdownStructure>> = {}
) {
	await render(MarkdownStructure, {
		doc: parseMarkdown(DOC),
		name: 'report.md',
		settings: { auiOptions: {}, format: { locale: 'en' } },
		...more
	});
	// It fills what its host gives it.
	document.querySelector<HTMLElement>('.au-linked-files')!.style.height =
		'600px';
}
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
			.toEqual(['method.md', 'report.md', 'rates.json']);
		await page.getByRole('link', { name: 'rates.json' }).click();
		expect(openLink).toHaveBeenLastCalledWith('/rates.json', { beside: false });
		await expect
			.element(page.getByText(t('link.missing', { file: '/rates.json' })))
			.toBeVisible();
	});

	it('opens the document shown inside itself, as what it lists, with no menu while that would do nothing', async () => {
		await show({
			...beside,
			localFile: (path) =>
				Promise.resolve(new Blob([path === '/report.md' ? DOC : METHOD]))
		});
		const arrow = (file: string) =>
			page.getByRole('button', { name: t('linked.open', { file }) });
		await arrow('method.md').click();
		const line = page.getByRole('link', { name: 'report.md' });
		await expect.element(line).toBeVisible();
		rightClick(line.element());
		await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
		await arrow('report.md').click();
		await expect
			.poll(() => lines().slice(5, 11))
			.toEqual([
				'method.md',
				'report.md',
				`map.png ${t('linked.isShown')}`,
				'method.md',
				`old.csv ${t('linked.notFound')}`,
				'rates.json'
			]);
		rightClick(line.element());
		await page.getByRole('menuitem', { name: t('common.collapseAll') }).click();
		await expect.poll(lines).toHaveLength(9);
	});

	it('leaves a document unread that would freeze the page, and opens the rest', async () => {
		const slow = `${'*a'.repeat(30_000)} [x](rates.json)`;
		const texts: Record<string, string> = {
			'/slow.md': slow,
			'/also.md': `${slow} more`,
			'/long.md': `${'Words in a row.\n\n'.repeat(1000)}[y](long.json)`
		};
		await show({
			...beside,
			doc: parseMarkdown('[s](slow.md) [a](also.md) [l](long.md)'),
			linkPlaces: (hrefs) =>
				Promise.resolve(
					hrefs.map((h): LinkPlace => ({
						kind: 'file',
						path: h.replace(/^\//, '')
					}))
				),
			localFile: (path) => Promise.resolve(new Blob([texts[path] ?? '']))
		});
		await expect.poll(lines).toContain('long.md');
		rightClick(document.querySelector('.au-linked-files .head')!);
		await page.getByRole('menuitem', { name: t('common.expandAll') }).click();
		await expect
			.poll(() => lines().slice(1), { timeout: 12_000 })
			.toEqual([
				'slow.md',
				t('linked.slow'),
				'also.md',
				t('linked.slow'),
				'long.md',
				'long.json'
			]);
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

	it('keeps its buttons on the screen and cuts a long name', async () => {
		await page.viewport(390, 800);
		const long = `${'a'.repeat(190)}.md`;
		for (const mode of ['list', 'diagram']) {
			pagePicks.set(PICKS.linkedMode, mode);
			await show({ doc: parseMarkdown(`[l](${long}) [l](${long})`) });
			await expect.element(page.getByRole('link')).toBeVisible();
			const last = page
				.getByRole('button', { name: t('linked.modeDiagram') })
				.element();
			expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(390);
			if (mode === 'list') {
				const name = page.getByRole('link').element();
				expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
				expect(name.getBoundingClientRect().right).toBeLessThan(390);
			}
			cleanup();
		}
		pagePicks.set(PICKS.linkedMode, 'list');
	});

	it.each(['list', 'diagram'])(
		'shows a masked name in the %s, and no search finds it or marks it',
		async (mode) => {
			pagePicks.set(PICKS.linkedMode, mode);
			await show({
				doc: parseMarkdown(
					'---\nclient: secret.json\n---\n\n[a](a.md) [open](open.json) [w](https://x.example/a)\n'
				),
				settings: {
					auiOptions: { client: { mask: 'redact' } },
					format: { locale: 'en' }
				},
				linkPlaces: (hrefs) =>
					Promise.resolve(
						hrefs.map((href): LinkPlace => ({
							kind: 'file',
							path: href.replace(/^\//, '')
						}))
					),
				localFile: (path) =>
					Promise.resolve(
						{
							'/a.md': new Blob([
								'---\nowner: hushed.json\n---\n\n[o](open2.json)'
							]),
							'/a.aui.json': new Blob(['{"owner":{"mask":"redact"}}'])
						}[path]
					)
			});
			await page
				.getByRole('button', { name: t('linked.open', { file: 'a.md' }) })
				.click();
			await expect.element(page.getByText('hushed.json')).toBeVisible();
			await expect.element(page.getByText('secret.json')).toBeVisible();
			const box = page.getByRole('searchbox');
			for (const word of ['secret', 'hushed']) {
				await box.fill(word);
				await expect
					.poll(
						() => document.querySelector('[role=search]')?.textContent ?? ''
					)
					.toContain(t('find.noMatches'));
				expect(
					document.querySelectorAll('.au-linked-files .match')
				).toHaveLength(0);
			}
			await box.fill('open');
			await expect
				.poll(() => document.querySelectorAll('.au-linked-files .match').length)
				.toBe(2);
			pagePicks.set(PICKS.linkedMode, 'list');
		}
	);

	it('marks the names its search finds, and goes to them', async () => {
		await show();
		await page.getByRole('searchbox').fill('.csv');
		await expect
			.poll(() => document.querySelector('.au-linked .current')?.textContent)
			.toContain('old.csv');
	});
});

describe('the diagram of the files a markdown file shows and links to', () => {
	afterEach(() => pagePicks.set(PICKS.linkedMode, 'list'));
	const boxes = () =>
		[...document.querySelectorAll('.au-linked-box')].map((b) =>
			b.textContent?.replace(/\s+/g, ' ').trim()
		);
	const pick = (name: string) =>
		page.getByRole('button', { name, exact: true }).click();

	it('shows what is open in the list, and the list what is opened in it', async () => {
		await page.viewport(1100, 700);
		await show({ ...beside, openLink: () => ({ opened: true }) });
		const method = () =>
			page.getByRole('button', {
				name: t('linked.open', { file: 'method.md' })
			});
		await method().click();
		await expect.poll(lines).toContain('rates.json');
		await pick(t('linked.modeDiagram'));
		await expect.poll(boxes).toHaveLength(2);
		expect(boxes()[1]).toContain('rates.json');
		expect(
			document.querySelectorAll('.au-linked-diagram .lines path')
		).toHaveLength(1);
		await method().click();
		await expect.poll(boxes).toHaveLength(1);
		await pick(t('linked.modeList'));
		await expect.poll(lines).not.toContain('rates.json');
	});

	it('opens and closes everything from the menu of a box, and of a line in the list', async () => {
		await page.viewport(1100, 700);
		await show(beside);
		await pick(t('linked.modeDiagram'));
		await expect.poll(() => boxes()[0]).toContain(t('linked.notFound'));
		await page
			.getByRole('button', { name: t('linked.menu', { file: 'report.md' }) })
			.click();
		await page.getByRole('menuitem', { name: t('linked.expandLevel') }).click();
		await expect.poll(boxes).toHaveLength(2);
		rightClick(document.querySelector('.au-linked-box .head')!);
		await page.getByRole('menuitem', { name: t('common.collapseAll') }).click();
		await expect.poll(boxes).toHaveLength(1);
		await pick(t('linked.modeList'));
		await expect.poll(lines).toContain('method.md');
		rightClick(page.getByRole('link', { name: 'method.md' }).element());
		await page.getByRole('menuitem', { name: t('common.expandAll') }).click();
		await expect.poll(lines).toContain('rates.json');
	});

	it('keeps the row in place as it opens, and takes the arrow keys along the lines', async () => {
		await page.viewport(1100, 700);
		const openLink = vi.fn(() => ({ opened: true as const }));
		await show({ ...beside, openLink });
		await pick(t('linked.modeDiagram'));
		await expect.poll(() => boxes()[0]).toContain(t('linked.notFound'));
		const row = () =>
			document.querySelector<HTMLElement>('.au-linked-diagram .selected');
		page.getByRole('application').element().focus();
		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
		await expect.poll(() => row()?.textContent).toContain('method.md');
		const top = row()!.getBoundingClientRect().top;
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(boxes).toHaveLength(2);
		await expect.poll(() => boxes()[1]).toContain('rates.json');
		expect(row()!.getBoundingClientRect().top).toBeCloseTo(top, 0);
		await userEvent.keyboard('{ArrowRight}{ArrowDown}{Enter}');
		expect(openLink).toHaveBeenLastCalledWith('/rates.json', { beside: false });
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(() => row()?.textContent).toContain('method.md');
	});
});
