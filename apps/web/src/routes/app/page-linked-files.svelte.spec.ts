// The structure of a markdown file, the list of its files, on the app's page: the search goes with what shows, and Back
// returns to the list as it was.
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	NOTHING_KEPT,
	openApp,
	rememberFolder,
	shownEditor
} from './page-testing.ts';

const FILES = {
	'm.md':
		'# M\n\nThe harvest was late. [a](a.md) [b](b.md)\n\nharvest again\n\n```csv #sums\nn\n1\n```\n',
	'a.md': '# A\n\nharvest in a. [d](d.json)\n',
	'b.md': '# B\n\n[a](a.md)\n',
	'd.json': '{"v":"harvest"}'
};
const button = (name: string) =>
	page.getByRole('button', { name, exact: true }).first();
const names = () =>
	[...document.querySelectorAll('.au-linked .line')].map((l) =>
		l.textContent?.replace(/\s+/g, ' ').trim()
	);
/** Opens m.md from a folder, at its structure. */
async function atStructure(
	files: Record<string, string> = {},
	listed = ['sums', 'a.md', 'b.md']
) {
	await rememberFolder({ ...FILES, ...files });
	await openApp(
		{ folder: 'page-spec', file: 'm.md', layout: 'one', panes: 'structure' },
		NOTHING_KEPT
	);
	await expect
		.poll(names)
		.toEqual(
			listed.map((n) => (n === 'm.md' ? `m.md ${t('linked.isThis')}` : n))
		);
}
/** Types in the search of the status bar, and gives what it says it found. */
async function finds(words: string) {
	const box = page.getByRole('searchbox').last();
	await box.fill(words);
	return () =>
		box.element().closest('[role=search]')?.textContent?.replace(/\s+/g, ' ');
}

describe('the search after a visit to the structure', () => {
	it('looks through the page again once the preview shows', async () => {
		await atStructure();
		await button(t('app.preview')).click();
		await expect.element(page.getByText('harvest again')).toBeVisible();
		await button(t('common.structure')).click();
		await expect.poll(names).toContain('a.md');
		await expect.poll(await finds('harvest')).toContain(t('find.noMatches'));
		await button(t('app.preview')).click();
		await expect.poll(await finds('harvest')).toMatch(/1 \D+ 2/);
	});

	it('looks through a file opened from the list', async () => {
		await atStructure();
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await expect.element(page.getByText(/harvest in a/)).toBeVisible();
		await expect.poll(await finds('harvest')).toMatch(/1 \D+ 1/);
	});
});

describe('Back from a file opened in the list', () => {
	it('returns to the list as it was, its documents open', async () => {
		await atStructure();
		await page
			.getByRole('button', { name: t('linked.open', { file: 'b.md' }) })
			.click();
		await expect.poll(names).toHaveLength(4);
		const before = names();
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await expect.element(page.getByText(/harvest in a/)).toBeVisible();
		history.back();
		await expect.poll(names).toEqual(before);
	});

	it('returns to the diagram too, where it was moved to', async () => {
		await atStructure();
		await button(t('linked.modeDiagram')).click();
		await page
			.getByRole('button', { name: t('linked.open', { file: 'b.md' }) })
			.click();
		const boxes = () => document.querySelectorAll('.au-linked-box').length;
		const moved = () =>
			document.querySelector<HTMLElement>('.au-linked-diagram .drawing')?.style
				.transform;
		await expect.poll(boxes).toBe(2);
		await button(t('structure.zoomIn')).click();
		await new Promise(requestAnimationFrame);
		const before = moved();
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await expect.element(page.getByText(/harvest in a/)).toBeVisible();
		history.back();
		await expect.poll(boxes).toBe(2);
		await expect.poll(moved).toBe(before);
	});
});

describe('what is open in the list and the diagram', () => {
	const boxes = () => document.querySelectorAll('.au-linked-box').length;
	const moved = () =>
		document.querySelector<HTMLElement>('.au-linked-diagram .drawing')?.style
			.transform;
	it('stays as Files closes beside it, and through a visit to the preview', async () => {
		await rememberFolder(FILES);
		await openApp(
			{
				folder: 'page-spec',
				file: 'm.md',
				layout: 'side',
				panes: 'files,structure'
			},
			NOTHING_KEPT
		);
		await button(t('linked.modeDiagram')).click();
		await page
			.getByRole('button', { name: t('linked.open', { file: 'b.md' }) })
			.click();
		await expect.poll(boxes).toBe(2);
		await button(t('structure.zoomIn')).click();
		const before = moved();
		const files = page.getByRole('button', { name: t('common.files') }).first();
		await files.click();
		await expect
			.poll(() => new URLSearchParams(location.search).get('panes'))
			.toBe('structure');
		await expect.poll(boxes).toBe(2);
		await expect.poll(moved).toBe(before);
		await button(t('app.preview')).click();
		await expect.poll(boxes).toBe(0);
		await button(t('common.structure')).click();
		await expect.poll(boxes).toBe(2);
		await button(t('linked.modeList')).click();
	});
});

describe('a linked document changed on disk while another view showed', () => {
	it('lists its new links once the structure shows again', async () => {
		await atStructure();
		await page
			.getByRole('button', { name: t('linked.open', { file: 'b.md' }) })
			.click();
		await expect.poll(names).toEqual(['sums', 'a.md', 'b.md', 'a.md']);
		await button(t('app.preview')).click();
		await rememberFolder({ ...FILES, 'b.md': '[d](d.json) [x](gone.md)' });
		await button(t('common.structure')).click();
		await expect
			.poll(names)
			.toEqual([
				'sums',
				'a.md',
				'b.md',
				'd.json',
				`gone.md ${t('linked.notFound')}`
			]);
	});
});

describe('the steps of history around the list', () => {
	const panes = () => new URLSearchParams(location.search).get('panes');
	const file = () => new URLSearchParams(location.search).get('file');
	const openA = async () => {
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await expect.element(page.getByText(/harvest in a/)).toBeVisible();
		await expect.poll(panes).toBe('preview');
	};
	/** Shows the text of the document beside it and types in it. */
	async function type() {
		await page
			.getByRole('button', { name: t('app.paneEditor') })
			.first()
			.click();
		await expect.poll(shownEditor).toBeTruthy();
		const editor = shownEditor()!;
		editor.dispatch({
			changes: { from: editor.state.doc.length, insert: 'TYPED' }
		});
	}
	const cancel = async (name: string) => {
		const asks = page.getByRole('dialog', {
			name: t('app.saveFirstTitle', { file: name })
		});
		await asks.getByRole('button', { name: t('common.cancel') }).click();
		await expect.element(asks).not.toBeInTheDocument();
	};

	it('Back, then Cancel, leaves the page as it was, what was typed in sight', async () => {
		await atStructure();
		await openA();
		await type();
		await expect.poll(panes).toContain('editor');
		const before = panes();
		history.back();
		await cancel('a.md');
		await expect.poll(file).toBe('a.md');
		await expect.poll(panes).toBe(before);
		expect(names()).toEqual([]);
		expect(shownEditor()?.state.doc.toString()).toContain('TYPED');
	});

	it('Forward shows a file as it was left, in its preview', async () => {
		await atStructure();
		await openA();
		history.back();
		await expect.poll(names).toContain('b.md');
		history.forward();
		await expect
			.element(page.getByRole('heading', { name: 'A', exact: true }))
			.toBeVisible();
		await expect.poll(panes).toBe('preview');
		expect(names()).toEqual([]);
		// And the list is still a step back.
		history.back();
		await expect.poll(names).toContain('b.md');
	});

	it('Cancel on a click in the list makes no step', async () => {
		await atStructure();
		await type();
		const push = vi.spyOn(history, 'pushState');
		await page.getByRole('link', { name: 'a.md' }).first().click();
		await cancel('m.md');
		await new Promise((done) => setTimeout(done, 100));
		expect(push).not.toHaveBeenCalled();
		expect(names()).toContain('a.md');
		push.mockRestore();
	});

	it('a link to the document itself is a step back to the list too', async () => {
		await atStructure({ 'm.md': '# M\n\n[me](m.md) [a](a.md)\n' }, [
			'm.md',
			'a.md'
		]);
		await page.getByRole('link', { name: 'm.md' }).first().click();
		await expect.poll(panes).toBe('preview');
		history.back();
		await expect.poll(panes).toBe('structure');
	});
});
