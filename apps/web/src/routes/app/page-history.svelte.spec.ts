import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { goBackTo, openApp, rememberFolder } from './page-testing.ts';

afterEach(() => vi.restoreAllMocks());

/** Watches the entries added to history, and gives what the address of each names. */
function steps() {
	const push = vi.spyOn(history, 'pushState');
	return () =>
		push.mock.calls.map(([, , url]) => {
			const { searchParams } = new URL(String(url), location.href);
			return Object.fromEntries(
				['example', 'folder', 'dir', 'file'].flatMap((k) => {
					const v = searchParams.get(k);
					return v ? [[k, v]] : [];
				})
			);
		});
}

const FOLDER = {
	'cities.json': '[{"city":"Brno"}]',
	'notes/deep/plan.json': '{"step":"pack"}'
};

describe('an address the app completes by itself is no step', () => {
	it.each<[string, Record<string, string>, RegExp]>([
		[
			'an example',
			{ example: 'orders' },
			/example=orders&examples&dir=.*preview/
		],
		[
			'an example with a layout',
			{ example: 'orders', layout: 'one', panes: 'files' },
			/example=orders&examples&dir=.*preview/
		],
		['the examples', { examples: '' }, /example=welcome&examples.*preview/],
		['a folder not remembered', { folder: 'gone' }, /example=welcome.*preview/],
		[
			'a file of a folder not remembered',
			{ folder: 'gone', file: 'a.json' },
			/folder=gone&file=a\.json.*preview/
		],
		[
			'a folder inside a remembered one',
			{ folder: 'page-spec', dir: 'notes/deep' },
			/folder=page-spec&dir=notes\/deep&.*panes/
		],
		[
			'a file in a remembered folder',
			{ folder: 'page-spec', file: 'notes/deep/plan.json' },
			/file=notes\/deep\/plan\.json&.*preview/
		]
	])('%s', async (_, query, address) => {
		await rememberFolder(FOLDER);
		const made = steps();
		await openApp(query);
		await expect.poll(() => location.search).toMatch(address);
		expect(made()).toEqual([]);
	});
});

describe('what the reader does is one step', () => {
	it('Examples clicked with nothing open: the example it opens is part of the step', async () => {
		const made = steps();
		await openApp();
		await page
			.getByRole('link', { name: t('folders.examples') })
			.first()
			.click();
		await expect.poll(() => location.search).toContain('example=welcome');
		expect(made()).toEqual([{ example: 'welcome' }]);
	});

	it('Back to a folder that is listed only then corrects its entry, adding none', async () => {
		await rememberFolder(FOLDER);
		await openApp({ folder: 'page-spec' });
		await expect.poll(() => location.search).toMatch(/folder=page-spec.*panes/);
		// Adds an entry itself, standing in for the one Back returns to.
		goBackTo({ folder: 'page-spec', dir: 'notes/deep' });
		const made = steps();
		await expect.element(page.getByText('plan.json').first()).toBeVisible();
		await expect.poll(() => location.search).toMatch(/dir=notes\/deep&.*panes/);
		expect(made()).toEqual([]);
	});
});
