import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import type { WebMedia } from './context';
import { renderView } from './table-testing';
import Preview from './Preview.svelte';
import './layout.css';

const ICON = `${location.origin}/apps/web/static/icon-192.png`;
const EVERY: WebMedia = { sites: ['*'], allow: () => {} };
const NONE: WebMedia = { sites: [], allow: () => {} };

const show = (
	value: unknown,
	options: Record<string, object>,
	webMedia: WebMedia,
	more: object = {}
) =>
	renderView(Preview, {
		value,
		auiOptions: parseAui(JSON.stringify(options), 'en').auiOptions,
		webMedia,
		...more
	});

/** Lists what the page's images from the web ask for, by their query. */
const loaded = () =>
	[...document.querySelectorAll('img')]
		.map((i) => i.getAttribute('src') ?? '')
		.filter((src) => src.startsWith('http'))
		.map((src) => src.slice(ICON.length));
const offer = () => document.querySelector('.au-web-images');
const buttons = () =>
	[...document.querySelectorAll('.au-web-images button')].map((b) =>
		b.textContent.trim()
	);
const showThem = () =>
	page.getByRole('button', { name: /^Show (it|them)$/ }).click();

const PEOPLE = [
	{ user: 'ana', token: 'S-1', photo: `${ICON}?ana` },
	{ user: 'bob', token: 'S-2', photo: `${ICON}?bob` }
];
const BUILT = {
	$: { compute: { pic: `'${ICON}?d=' + token` } },
	pic: { format: 'image' }
};

describe('an image whose address a formula builds', () => {
	it('waits where every site is allowed, and says what would go out, once for the document', async () => {
		await show(PEOPLE, BUILT, EVERY);
		await expect.poll(offer).not.toBeNull();
		// Those that stand in the data load as before.
		expect(loaded().sort()).toEqual(['?ana', '?bob']);
		expect(offer()?.textContent).toContain('contain values from this file');
		expect(offer()?.textContent).toContain(location.host);
		expect(offer()?.textContent).toContain(`${ICON}?d=S-1`);
		expect(buttons()).toEqual(['Show them']);
		await showThem();
		await expect
			.poll(() => loaded().sort())
			.toEqual(['?ana', '?bob', '?d=S-1', '?d=S-2']);
		expect(offer()).toBeNull();
	});

	it('shares one offer with those that stand in the data, whose site alone doesn’t show it', async () => {
		await show(PEOPLE, BUILT, NONE);
		await expect.poll(buttons).toEqual(['Show them', `From ${location.host}…`]);
		expect(document.querySelectorAll('.au-web-images')).toHaveLength(1);
		expect(offer()?.textContent).toContain('4 images');
		await page.getByRole('button', { name: /^From / }).click();
		await page.getByRole('button', { name: 'Show them on this page' }).click();
		await expect.poll(() => loaded().sort()).toEqual(['?ana', '?bob']);
		await expect.poll(buttons).toEqual(['Show them']);
		await showThem();
		await expect.poll(() => loaded()).toHaveLength(4);
	});

	it('is as written where the formula only passes a field on', async () => {
		await show(
			PEOPLE.map(({ user, photo }) => ({ user, from: photo })),
			{ $: { compute: { pic: 'from' } }, pic: { format: 'image' } },
			EVERY
		);
		await expect.poll(() => loaded()).toContain('?ana');
		expect(offer()).toBeNull();
	});

	it('waits in markdown a formula writes, whose link says its whole address', async () => {
		await show(
			PEOPLE.map(({ user, token }) => ({ user, token })),
			{
				$: {
					compute: {
						note: `'![Hill](${ICON}?md=' + token + ') [more](https://a.test/?d=' + token + ')'`
					}
				},
				note: { format: 'markdown' }
			},
			EVERY
		);
		await expect.poll(buttons).toEqual(['Show them']);
		expect(loaded()).toEqual([]);
		await expect
			.poll(() =>
				[...document.querySelectorAll('a[href^="https://a.test"]')].map((a) =>
					a.getAttribute('title')
				)
			)
			.toContain(t('value.openLink', { host: 'https://a.test/?d=S-1' }));
		await showThem();
		await expect.poll(() => loaded().sort()).toEqual(['?md=S-1', '?md=S-2']);
	});

	it('asks again for a site the answer didn’t name', async () => {
		const other = location.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
		const elsewhere = ICON.replace(location.hostname, other);
		const at = (base: string) => ({
			$: { compute: { pic: `'${base}?d=' + token` } },
			pic: { format: 'image' }
		});
		const rows = [{ user: 'ana', token: 'S-1' }];
		const { rerender } = await show(rows, at(ICON), EVERY);
		await expect.poll(offer).not.toBeNull();
		await showThem();
		await expect.poll(loaded).toEqual(['?d=S-1']);
		await rerender({
			auiOptions: parseAui(JSON.stringify(at(elsewhere)), 'en').auiOptions
		});
		await expect.poll(() => offer()?.textContent).toContain(other);
		expect(offer()?.textContent).not.toContain(location.host);
		expect(document.querySelector(`img[src*="${other}"]`)).toBeNull();
	});

	it('waits in a file a markdown document embeds, whose own images don’t', async () => {
		await show(
			parseMarkdown('# Hi\n\n[People](people.json "embed")\n'),
			{
				'$.blocks.people': BUILT.$,
				'$.blocks.people[*].pic': BUILT.pic
			},
			EVERY,
			{
				localFile: (path: string) =>
					Promise.resolve(
						path === 'people.json'
							? new Blob([JSON.stringify(PEOPLE)])
							: undefined
					)
			}
		);
		await expect.poll(buttons).toEqual(['Show them']);
		await expect.poll(() => loaded().sort()).toEqual(['?ana', '?bob']);
		expect(offer()?.textContent).toContain(`${ICON}?d=S-1`);
	});
});
