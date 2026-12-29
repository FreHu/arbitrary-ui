import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import '../render/layout.css';
import { heading, tooltipOf } from '../render/table-testing';
import { viewerDoc as doc } from './doc-testing';
import Viewer from '../Viewer.svelte';
import ViewMenu from '../render/ViewMenu.svelte';
import { ViewStatus } from './view-status.svelte';

// What the document layer does alike in every host, through Viewer.svelte (VS Code, the tag).

const CSV = 'sku,price\nA-1,10\nB-2,20\nC-3,30\n';
const ORDERS = '[{"id":1,"name":"a"},{"id":2,"name":"b"}]';

const rows = () => document.querySelectorAll('.au-table tbody tr').length;
const partShown = 'Showing the first 5,000 of 3,000,000 items.';

describe('the document layer', () => {
	it('shows nothing of the document before when the host opens another under the same name that doesn’t read', async () => {
		const props = $state({
			doc: doc(ORDERS, { name: 'data.json', document: '1' })
		});
		await render(Viewer, props);
		await expect.poll(rows).toBe(2);

		props.doc = doc('{"a": ', { name: 'data.json', document: '2' });
		await expect.element(page.getByRole('alert')).toBeVisible();
		expect(rows()).toBe(0);
		// The strip says why: no line saying the text is empty besides.
		expect(page.getByText(t('app.noDocument')).elements()).toHaveLength(0);
	});

	it('says the text is empty rather than why empty text doesn’t read, the document before gone', async () => {
		const props = $state({ doc: doc(ORDERS, { name: 'data.json' }) });
		await render(Viewer, props);
		await expect.poll(rows).toBe(2);

		props.doc = doc('', { name: 'data.json' });
		await expect.element(page.getByText(t('app.noDocument'))).toBeVisible();
		expect(rows()).toBe(0);
		expect(document.querySelector('[role=alert]')).toBeNull();
	});

	it('names the aui files options come from when more than one does, each with how many it sets', async () => {
		const props = $state({
			doc: doc(ORDERS, {
				name: 'orders.json',
				auiFiles: [
					{ kind: 'folder', file: 'aui.json', options: 12 },
					{ kind: 'own', file: 'orders.aui.json', options: 1 }
				]
			})
		});
		await render(Viewer, props);
		await expect
			.element(page.getByRole('status').filter({ hasText: 'Options from' }))
			.toHaveTextContent(
				'Options from aui.json (12 options) and orders.aui.json (1 option).'
			);

		props.doc = doc(ORDERS, {
			name: 'orders.json',
			auiFiles: [{ kind: 'own', file: 'orders.aui.json', options: 3 }]
		});
		await expect.poll(() => document.querySelector('.au-aui-files')).toBeNull();
	});

	it('opens an aui file the note names, for a host that can', async () => {
		const openAui = vi.fn();
		const folder = {
			kind: 'folder' as const,
			file: 'aui.json',
			options: 2,
			entry: 1
		};
		await render(Viewer, {
			doc: doc(ORDERS, {
				name: 'orders.json',
				auiFiles: [
					folder,
					{ kind: 'own', file: 'orders.aui.json', options: 1 }
				],
				openAui
			})
		});
		await page.getByRole('button', { name: 'aui.json', exact: true }).click();
		expect(openAui).toHaveBeenCalledWith(folder);
		await expect
			.element(page.getByRole('status').filter({ hasText: 'Options from' }))
			.toHaveTextContent(
				'Options from aui.json (2 options) and orders.aui.json (1 option).'
			);
	});

	it('keeps why the text doesn’t read off paper', async () => {
		await render(Viewer, { doc: doc('{"a": ', { name: 'broken.json' }) });
		await expect
			.element(page.getByRole('alert'))
			.toHaveClass(/(^|\s)screen-only(\s|$)/);
	});

	it('layers what the file states under the text’s own comments', async () => {
		const yaml =
			'shop:\n  # Shown on invoices\n  name: Northwind\n  currency: EUR\n';
		await render(Viewer, {
			doc: doc(yaml, {
				name: 'shop.yaml',
				fileOptions: {
					'$.shop.name': { description: 'From the file' },
					'$.shop.currency': { description: 'Currency from the file' }
				}
			})
		});
		await expect
			.poll(() => tooltipOf('Currency'))
			.toBe('Currency from the file');
		expect(tooltipOf('Name')).toBe('Shown on invoices');
	});

	it('stops saying only part of the file shows once its text is edited', async () => {
		const part = { shown: 5000, total: 3_000_000 };
		const value = [{ sku: 'A-1' }];
		const props = $state({ doc: doc('', { value, part }) });
		await render(Viewer, props);
		await expect.element(page.getByText(partShown)).toBeVisible();

		props.doc = doc(CSV, { part });
		await expect.poll(rows).toBe(3);
		expect(page.getByText(partShown).elements()).toHaveLength(0);
	});

	it('neither saves nor offers Save into an aui file that isn’t JSON', async () => {
		const saveView = vi.fn();
		const viewStatus = new ViewStatus();
		await render(Viewer, {
			doc: doc(CSV, { saveView, savesView: true, auiInvalid: true }),
			host: { viewStatus }
		});
		await expect.poll(rows).toBe(3);
		await userEvent.click(heading('Price').querySelector('button')!);
		await render(ViewMenu, { status: viewStatus, locale: 'en' });
		await page.getByRole('button', { name: t('app.saveViewUnsaved') }).click();
		await expect
			.element(page.getByRole('menuitem', { name: t('app.saveView') }))
			.toBeDisabled();
		await new Promise((r) => setTimeout(r, 500));
		expect(saveView).not.toHaveBeenCalled();
	});

	it('shows numbers in the outline as written in the text', async () => {
		await render(Viewer, {
			doc: doc('{"price": 1.50, "count": 2}', { view: 'outline' })
		});
		await expect.element(page.getByText('1.50')).toBeVisible();
	});

	describe('a token', () => {
		const at = (ms: number) => Math.round((Date.now() + ms) / 1000);
		const YEAR = 366 * 24 * 3_600_000;
		const note = () =>
			document
				.querySelector('.au-token')
				?.textContent.replace(/\s+/g, ' ')
				.trim();

		it('says of tokens compared that nobody checked them, printed too', async () => {
			await render(Viewer, {
				doc: doc('{"a": {}, "b": {}}', {
					tokens: ['a', 'b'].map((name) => ({
						name,
						token: { kind: 'signed' }
					}))
				})
			});
			const said = page.getByText(t('document.tokensUnchecked'));
			await expect.element(said).toBeVisible();
			expect(said.element().closest('.screen-only')).toBeNull();
		});

		it.each([
			[/ Expired 3 years ago\. /, { exp: at(-3 * YEAR - 1000) }],
			[/ Expires in 2 years\. /, { exp: at(2 * YEAR + 60_000) }],
			[/ Not valid until /, { nbf: at(YEAR) }],
			[/ It names no expiry\. /, { sub: 'ann' }]
		])('says it above its header and payload: %s', async (time, claims) => {
			await render(Viewer, { doc: doc(madeUpToken(claims)) });
			await expect.poll(note).toMatch(time);
			expect(note()).toContain(t('document.tokenUnchecked'));
			await expect.element(page.getByText('made-up-key')).toBeVisible();
		});

		it('unsigned: anyone could have written it', async () => {
			await render(Viewer, { doc: doc(madeUpToken({}, '{"alg":"none"}')) });
			await expect.poll(note).toContain(t('document.tokenUnsigned'));
		});

		it('encrypted: only its header shows, with no word of an expiry', async () => {
			const [head] = madeUpToken({}, '{"alg":"dir","enc":"A256GCM"}').split(
				'.'
			);
			await render(Viewer, { doc: doc(`${head}..aXY.Y2lwaGVy.dGFn`) });
			await expect
				.poll(note)
				.toBe(`${t('document.token')} ${t('document.tokenEncrypted')}`);
			await expect.element(page.getByText('A256GCM')).toBeVisible();
		});

		it('cut short: says so beside what is left of it', async () => {
			const token = madeUpToken({
				sub: 'ann',
				scope: 'orders:read orders:write'
			});
			const signature = token.lastIndexOf('.');
			await render(Viewer, { doc: doc(token.slice(0, signature - 6)) });
			await expect
				.poll(note)
				.toBe(
					['token', 'tokenCut', 'tokenUnchecked']
						.map((k) => t(`document.${k}` as PlainKey))
						.join(' ')
				);
			await expect
				.element(page.getByText('ann', { exact: true }))
				.toBeVisible();
		});

		it('can’t be changed, and its masked expiry isn’t told', async () => {
			const canEdit = vi.fn();
			await render(Viewer, {
				doc: doc(madeUpToken({ exp: at(YEAR) }), {
					auiOptions: { exp: { mask: 'redact' } },
					writeText: () => Promise.resolve(undefined)
				}),
				host: { canEdit }
			});
			await expect
				.poll(note)
				.toBe(`${t('document.token')} ${t('document.tokenUnchecked')}`);
			expect(canEdit).toHaveBeenLastCalledWith(false, 'format');
		});
	});

	it('says when it took a guard off the JSON', async () => {
		await render(Viewer, { doc: doc(`)]}'\n{"a": 1}`) });
		await expect
			.element(
				page.getByText(
					t('app.framing', {
						framing: t('wire.afterGuard', { guard: ")]}'" })
					})
				)
			)
			.toBeVisible();
	});

	it('never says a long markdown text is empty while it times the text', async () => {
		// Past markdownCheck's SHORT: timed in a worker before it reads.
		const text = `# Long notes\n\n${'A paragraph of words.\n\n'.repeat(500)}`;
		let saidEmpty = false;
		const watch = new MutationObserver(() => {
			saidEmpty ||= document.body.textContent.includes(t('app.noDocument'));
		});
		watch.observe(document.body, { subtree: true, childList: true });
		await render(Viewer, {
			doc: doc(text, { name: 'notes.md', view: 'preview' })
		});
		await expect
			.element(page.getByRole('heading', { name: 'Long notes' }))
			.toBeVisible();
		watch.disconnect();
		expect(saidEmpty).toBe(false);
	});
});
