// A click on a link in an exported page to a file it carries, and the way back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { hashOf, placeOf } from './carried-pages.svelte.ts';
import ExportedPage from './ExportedPage.svelte';
import './export.css';

const WORDS = 'Words of the report, one after another.\n\n'.repeat(60);
const FILES: Record<string, string> = {
	'data/orders.csv':
		'id,mail,note,go,to\n1,ann@example.com,kept,leads nowhere,gone.md\n2,bo@example.com,kept,leads on,../docs/method.md\n3,cy@example.com,kept,stays,\n',
	'data/orders.aui.json':
		'{"id":{"label":"Order"},"mail":{"mask":true},"note":{"hidden":true},"to":{"hidden":true},"go":{"link":"to"}}',
	'data/orders.css': '.au-table th { color: rgb(1, 2, 3); }',
	'docs/method.md': `# Method\n\n[the orders](../data/orders.csv) [the report](../report.md) [raw](raw.csv) [this text](method.md)\n\n[Rows](rows.csv "embed")\n\n${WORDS}## Prices\n\nEach.\n\n${WORDS}`,
	'docs/rows.csv': 'city\nBrno\n'
};
const REPORT = `# Report\n\n[method](docs/method.md) [prices](docs/method.md#prices) [gone](gone.csv) [other](other.html) [capitals](DATA/Orders.csv)\n\n${WORDS}[orders](data/orders.csv)\n\n${WORDS}`;

/** Draws the page as its code does, over the history as it stands. */
const draw = (more: { unlinked?: Record<string, string[]> } = {}) =>
	render(ExportedPage, {
		title: 'The report',
		printedName: 'report.md',
		value: parseMarkdown(REPORT),
		settings: {
			auiOptions: {},
			format: { locale: 'en' },
			theme: '',
			css: '',
			language: 'en'
		},
		read: (path: string) =>
			Promise.resolve(path in FILES ? new Blob([FILES[path]]) : undefined),
		paths: () => [...Object.keys(FILES), 'other.html'],
		...more
	});

let start: string;
let tab: string;
beforeEach(async () => {
	start = location.href;
	tab = document.title;
	history.replaceState(null, '', location.href.replace(/#.*$/, ''));
	await page.viewport(900, 600);
});
afterEach(() => {
	cleanup();
	history.replaceState(null, '', start);
	history.scrollRestoration = 'auto';
	document.title = tab;
});

const link = (name: string) => page.getByRole('link', { name, exact: true });
const heading = (name: string) => page.getByRole('heading', { name });
const arrow = (file: string) =>
	page.getByRole('button', { name: t('document.backTo', { file }) });
const columns = () =>
	[...document.querySelectorAll('th[data-key] .au-th-sort')].map((b) =>
		b.textContent?.trim()
	);

describe('a link in an exported page', () => {
	it('opens a file the page carries, with its own options and CSS, and Back returns to where the reader was', async () => {
		await draw();
		link('orders').element().scrollIntoView({ block: 'center' });
		const top = scrollY;
		expect(top).toBeGreaterThan(500);
		await link('orders').click();
		await expect.poll(columns).toContain('Order');
		expect(document.body.textContent).not.toContain('ann@example.com');
		const th = document.querySelector('.au-table th[data-key="id"]')!;
		expect(getComputedStyle(th).color).toBe('rgb(1, 2, 3)');
		expect(document.title).toBe('orders.csv');
		expect(location.hash).toBe('#file=data/orders.csv');
		expect(scrollY).toBe(0);
		// The page's own search opens, as on the report, and looks through the file.
		await userEvent.keyboard('{Control>}f{/Control}');
		await page.getByRole('searchbox').last().fill('kept');
		await userEvent.keyboard('{Escape}');
		await expect.element(arrow('report.md')).toBeVisible();
		history.back();
		await expect.element(heading('Report')).toBeInTheDocument();
		await expect.poll(() => Math.abs(scrollY - top)).toBeLessThan(2);
		expect(document.title).toBe('The report');
		expect(location.hash).toBe('');
	});

	it('leads on from a linked file, the arrow back to the one before, and to the report itself', async () => {
		await draw();
		await link('method').click();
		await expect.element(heading('Method')).toBeVisible();
		// What it embeds lies beside it, not beside the report.
		await expect.element(page.getByText('Brno')).toBeVisible();
		await link('the orders').click();
		await expect.poll(columns).toContain('Order');
		await arrow('method.md').click();
		await expect.element(heading('Method')).toBeVisible();
		await link('the report').click();
		await expect.element(heading('Report')).toBeVisible();
		expect(location.hash).toBe('');
		history.back();
		await expect.element(heading('Method')).toBeVisible();
	});

	it('goes to the heading it names, and finds a file in another letter case', async () => {
		await draw();
		await link('prices').click();
		await expect.element(heading('Prices')).toBeInViewport();
		expect(location.hash).toBe('#file=docs/method.md&at=prices');
		history.back();
		await link('capitals').click();
		await expect.poll(() => location.hash).toBe('#file=data/orders.csv');
	});

	it('is the browser’s where the page doesn’t carry the file, or it is a web page', async () => {
		await draw();
		const left: [string, boolean][] = [];
		const see = (e: MouseEvent) => {
			left.push([(e.target as Element).textContent, !e.defaultPrevented]);
			e.preventDefault();
		};
		addEventListener('click', see);
		try {
			await link('gone').click();
			await link('other').click();
		} finally {
			removeEventListener('click', see);
		}
		expect(left).toEqual([
			['gone', true],
			['other', true]
		]);
		await expect.element(heading('Report')).toBeVisible();
	});
});

describe('the keyboard and the other buttons of the mouse', () => {
	it('goes on from the file opened, and after the way back from the link that opened it', async () => {
		await draw();
		const orders = link('orders').element() as HTMLElement;
		orders.focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(columns).toContain('Order');
		await expect
			.poll(() => document.activeElement?.textContent?.trim())
			.toBe('orders.csv');
		await userEvent.keyboard('{Shift>}{Tab}{/Shift}{Enter}');
		await expect.element(heading('Report')).toBeInTheDocument();
		await expect.element(link('orders')).toHaveFocus();
	});

	it('leaves a tab to the browser, at an address that opens the file', async () => {
		await draw();
		const left: string[] = [];
		const see = (e: MouseEvent) => {
			const a = (e.target as Element).closest('a')!;
			if (!e.defaultPrevented) left.push(new URL(a.href).hash);
			e.preventDefault();
		};
		addEventListener('click', see);
		addEventListener('auxclick', see);
		try {
			await link('prices').click({ modifiers: ['Control'] });
			await link('orders').click({ button: 'middle' });
		} finally {
			removeEventListener('click', see);
			removeEventListener('auxclick', see);
		}
		expect(left).toEqual([
			'#file=docs/method.md&at=prices',
			'#file=data/orders.csv'
		]);
		await expect.element(heading('Report')).toBeInTheDocument();
		// A plain click still opens it here.
		await link('orders').click();
		await expect.poll(columns).toContain('Order');
	});

	it('goes to the top on a link to the text it is in, which is no step', async () => {
		await draw();
		await link('method').click();
		await expect.element(heading('Method')).toBeVisible();
		const steps = vi.spyOn(history, 'pushState');
		scrollTo(0, 800);
		(link('this text').element() as HTMLElement).click();
		await expect.poll(() => scrollY).toBe(0);
		expect(steps).not.toHaveBeenCalled();
		steps.mockRestore();
		await arrow('report.md').click();
		await expect.element(heading('Report')).toBeInTheDocument();
	});
});

describe('a link to a file whoever exported left out', () => {
	it('shows as words, in the document and in a linked file', async () => {
		await draw({
			unlinked: {
				'': ['gone.csv'],
				'docs/method.md': ['./raw.csv'],
				'data/orders.csv': ['gone.md']
			}
		});
		await expect.element(link('method')).toBeVisible();
		await expect.element(page.getByText('gone')).toBeVisible();
		expect(link('gone').elements()).toHaveLength(0);
		await link('method').click();
		await expect.element(heading('Method')).toBeVisible();
		await expect.element(page.getByText('raw')).toBeVisible();
		expect(link('raw').elements()).toHaveLength(0);
		await expect.element(link('the orders')).toBeVisible();
		// The link option of a table makes none either.
		await link('the orders').click();
		await expect.element(page.getByText('leads nowhere')).toBeVisible();
		expect(link('leads nowhere').elements()).toHaveLength(0);
		await expect.element(link('leads on')).toBeVisible();
	});
});

describe('a refresh and an address', () => {
	it('stay at the file, the way back still there', async () => {
		await draw();
		await link('orders').click();
		await expect.poll(columns).toContain('Order');
		cleanup();
		await draw();
		await expect.poll(columns).toContain('Order');
		await arrow('report.md').click();
		await expect.element(heading('Report')).toBeInTheDocument();
	});

	it('open the file named, never the report first; one the page lacks shows the report', async () => {
		history.replaceState(null, '', '#file=data/orders.csv');
		let report = false;
		const watch = new MutationObserver(
			() => (report ||= document.body.textContent.includes('Words of the'))
		);
		watch.observe(document.body, { subtree: true, childList: true });
		await draw();
		await expect.poll(columns).toContain('Order');
		watch.disconnect();
		expect(report).toBe(false);
		await arrow('report.md').click();
		await expect.element(heading('Report')).toBeVisible();
		cleanup();
		const said = vi.spyOn(console, 'error').mockReturnValue();
		history.replaceState(null, '', '#file=nope.csv');
		await draw();
		await expect.element(heading('Report')).toBeVisible();
		expect(location.hash).toBe('');
		said.mockRestore();
	});

	it('hold any name', () => {
		for (const place of [
			{ path: 'a b/c&d=+#é%.csv' },
			{ path: 'x.md', heading: 'a b&c' },
			{}
		])
			expect(placeOf(hashOf(place))).toEqual(place);
		expect(placeOf('#install')).toEqual({});
	});
});
