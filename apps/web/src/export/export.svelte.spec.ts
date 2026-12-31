import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { resolvedCatalog, type Catalog } from '@arbitrary-ui/core/i18n/index';
import enText from '@arbitrary-ui/core/i18n/en.json?raw';
import { exportHtml } from '@arbitrary-ui/viewer/export/page-testing';
import {
	APP_ID,
	asExported,
	dropPlain,
	CODE_ID,
	DAMAGED_ID,
	DOC_ID,
	FONTS_ID,
	PLAIN_ID,
	STYLE_ID
} from '@arbitrary-ui/viewer/export/page';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import ValueViewer from '@arbitrary-ui/viewer/ValueViewer.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

// Builds the page as vite.export.config.ts does: the bundled catalogs empty, the page's own language
// carried in the document.
vi.mock('@arbitrary-ui/core/i18n/en.json', () => ({ default: {} }));
vi.mock('@arbitrary-ui/core/i18n/cs.json', () => ({ default: {} }));
vi.mock('@arbitrary-ui/core/i18n/sk.json', () => ({ default: {} }));
vi.mock('@arbitrary-ui/core/i18n/uk.json', () => ({ default: {} }));

describe('a page a browser saved while it was open', () => {
	it('drops what was drawn and the styles added to it, and keeps what was exported', () => {
		const page = new DOMParser().parseFromString(
			`<html><head><title>t</title><style id="${FONTS_ID}">c{}</style><style id="${STYLE_ID}">a{}</style>
<style data-arbitrary-ui="custom">b{}</style><style>@page{}</style></head>
<body class="viewer-page"><div id="${PLAIN_ID}">plain</div><div id="${APP_ID}"><div class="au-root">drawn</div></div>
<script type="application/json" id="au-doc">1</script><div popover>left open</div>
<script data-path="a.png">x</script></body></html>`,
			'text/html'
		);
		const app = asExported(page);
		expect(app.childNodes).toHaveLength(0);
		expect([...page.head.children].map((e) => e.id || e.localName)).toEqual([
			'title',
			FONTS_ID,
			STYLE_ID
		]);
		expect([...page.body.children].map((e) => e.localName)).toEqual([
			'div',
			'div',
			'script',
			'script'
		]);
	});
});

describe('the loader of an exported page', () => {
	const face = (family: string, data: string) =>
		`@font-face{font-family:${family};src:url(data:font/woff2;base64,${data})}`;
	/** Makes a page whose code writes down the color it finds itself drawn in. */
	const made = (
		css: string,
		colorScheme?: 'light' | 'dark',
		js = `const app = document.getElementById('${APP_ID}'); app.textContent = 'drawn'; app.title = getComputedStyle(app).color;`
	) =>
		exportHtml(
			{
				js,
				css: `${css}#${APP_ID}{color:rgb(1, 2, 3)}`
			},
			{
				title: 't',
				read: {},
				value: 1,
				auiOptions: {},
				format: { locale: 'en' },
				theme: '',
				css: '',
				language: 'en',
				catalogs: { en: JSON.parse(enText) as Catalog },
				colorScheme
			}
		);
	/** Tells whether the page shows its plain copy. */
	const plainShows = (frame: HTMLIFrameElement) =>
		!!frame.contentDocument?.getElementById(PLAIN_ID)?.getClientRects().length;
	function show(html: string, sandbox?: string) {
		const frame = document.createElement('iframe');
		if (sandbox !== undefined) frame.setAttribute('sandbox', sandbox);
		frame.srcdoc = html;
		document.body.append(frame);
		onTestFinished(() => frame.remove());
		return frame;
	}
	/** Opens such a page, `head` added before the rest. */
	async function opened(css: string, head = '') {
		const frame = show((await made(css)).replace('<head>', `<head>${head}`));
		await expect
			.poll(() => frame.contentDocument?.getElementById(APP_ID)?.textContent, {
				timeout: 4000
			})
			.toBe('drawn');
		return frame.contentDocument!;
	}

	it('puts the styles in before the code draws', async () => {
		const page = await opened('');
		expect(page.getElementById(APP_ID)!.title).toBe('rgb(1, 2, 3)');
		// The unpacked code doesn't stay in the page: only what says the file is damaged, and the loader.
		expect(page.querySelectorAll('script:not([type])')).toHaveLength(2);
	});

	it('says so when the file was cut off, or its code can’t be unpacked, over the plain copy', async () => {
		const html = await made('');
		expect((await opened('')).getElementById(DAMAGED_ID)).toBe(null);
		const code = html.indexOf(`id="${CODE_ID}">`) + CODE_ID.length + 5;
		for (const damaged of [
			html.slice(0, code + 40),
			`${html.slice(0, code + 40)}AAAA${html.slice(code + 44)}`
		]) {
			const frame = show(damaged);
			await expect
				.poll(() => frame.contentDocument?.getElementById(DAMAGED_ID))
				.toBeTruthy();
			await expect.poll(() => plainShows(frame)).toBe(true);
		}
	});

	it('shows the plain copy where the code fails before it draws, and says that it is the browser', async () => {
		for (const js of ['throw new Error("old")', 'let a = ;']) {
			const frame = show(await made('', undefined, js));
			await expect.poll(() => plainShows(frame)).toBe(true);
			const doc = frame.contentDocument!;
			expect(doc.getElementById(DAMAGED_ID)!.textContent).toContain(
				"doesn't start in this browser"
			);
			// The viewer's styles would undo the copy's look.
			expect(doc.getElementById(STYLE_ID)).toBeNull();
		}
	});

	it('holds the copy back where only the end of the file is missing, as the page still draws', async () => {
		const html = await made('');
		const frame = show(html.slice(0, html.lastIndexOf('<script')));
		await expect
			.poll(() => frame.contentDocument?.getElementById(APP_ID)?.textContent)
			.toBe('drawn');
		expect(frame.contentDocument!.getElementById(DAMAGED_ID)).toBeTruthy();
		expect(plainShows(frame)).toBe(false);
	});

	/** Opens the page where scripts don't run, and gives the plain copy it then shows. */
	async function unscripted(html: string) {
		const frame = show(html, 'allow-same-origin');
		const said = () =>
			frame.contentDocument?.querySelector(`#${PLAIN_ID} .plain`);
		await expect
			.poll(() => said()?.getBoundingClientRect().height)
			.toBeGreaterThan(0);
		return said()!;
	}

	it('shows a plain copy where no scripts run, readable in light and dark', async () => {
		for (const [scheme, color] of [
			['light', 'rgb(0, 0, 0)'],
			['dark', 'rgb(255, 255, 255)']
		] as const) {
			const said = await unscripted(await made('', scheme));
			expect(said.textContent).toContain(t('document.exportPlainCopy'));
			expect(said.ownerDocument.defaultView!.getComputedStyle(said).color).toBe(
				color
			);
		}
	});

	/** Keeps the page from drawing for as long as it waits for its fonts. */
	const SLOW_FONTS =
		'<script>FontFace.prototype.load = () => new Promise(() => {})</script>';

	it('never shows it where scripts run, though the page takes long to draw', async () => {
		const html = await made(face('Slow', 'AAAA'));
		const frame = show(html.replace('<head>', `<head>${SLOW_FONTS}`));
		const copy = () => frame.contentDocument?.getElementById(PLAIN_ID);
		await expect.poll(() => !!copy()).toBe(true);
		for (let i = 0; i < 10; i++) {
			await new Promise(requestAnimationFrame);
			expect(copy()!.getClientRects()).toHaveLength(0);
		}
	});

	it('leaves what was drawn alone in a copy saved while the page was open, where no scripts run', async () => {
		const page = await opened('');
		asExported(page).textContent = 'drawn';
		dropPlain(page);
		const saved = `<!doctype html>\n${page.documentElement.outerHTML}`;
		expect(saved).not.toContain(`<div id="${PLAIN_ID}"`);
		const app = (frame: HTMLIFrameElement) =>
			frame.contentDocument?.getElementById(APP_ID);
		const still = show(saved, 'allow-same-origin');
		await expect
			.poll(() => app(still)?.getBoundingClientRect().height)
			.toBeGreaterThan(0);
		expect(app(still)!.textContent).toBe('drawn');
	});

	it('draws when a font can’t be read, and when one never loads', async () => {
		await opened(face('Broken', 'AAAA'));
		await opened(face('Slow', 'AAAA'), SLOW_FONTS);
	});
});

describe('an exported page', () => {
	it('shows its UI in the language it carries, without the bundled catalogs', async () => {
		const carried = JSON.parse(enText) as Catalog;
		// The bundled catalogs are empty here, as in the export bundle.
		expect(resolvedCatalog('en')).toEqual({});
		const rows = Array.from({ length: 30 }, (_, i) => ({
			id: i,
			name: `n${i}`
		}));
		await render(ValueViewer, {
			value: rows,
			settings: {
				auiOptions: {},
				format: { locale: 'en' },
				theme: '',
				css: '',
				language: 'en',
				catalogs: { en: carried }
			}
		});
		await expect
			.poll(() => document.querySelector('.au-root')?.textContent)
			.toContain('1–25 of 30');
		expect(document.querySelector('.au-root')!.textContent).not.toMatch(
			/\b[a-z]+\.[a-z][A-Za-z]+\b/
		);
	});

	it('says which day its formulas were worked out for, only where one reads the clock', async () => {
		const clock = {
			today: '2026-12-22',
			now: '2026-12-22T14:05:00.000+00:00'
		};
		const note = async (compute: Record<string, string>, fixed = true) => {
			const shown = await render(ValueViewer, {
				value: [
					{ id: 1, at: '2026-12-20' },
					{ id: 2, at: '2026-12-21' }
				],
				settings: {
					auiOptions: { $: { compute } },
					format: {
						locale: 'en-US',
						timeZone: 'UTC',
						...(fixed && { clock })
					},
					theme: '',
					css: '',
					language: 'en',
					brand: false,
					catalogs: { en: JSON.parse(enText) as Catalog }
				}
			});
			await expect
				.poll(() => document.querySelectorAll('.au-table tbody tr').length)
				.toBe(2);
			await new Promise((done) => setTimeout(done, 50));
			const said = document
				.querySelector('.au-formulas-as-of')
				?.textContent.trim()
				.replace(/\u202f/g, ' ');
			await shown.unmount();
			return said;
		};
		expect(await note({ age: 'today() - at' })).toBe(
			'Formulas as of Dec 22, 2026'
		);
		expect(await note({ age: 'now() - at' })).toBe(
			'Formulas as of Dec 22, 2026, 2:05 PM'
		);
		expect(await note({ twice: 'id * 2' })).toBeUndefined();
		// The app's formulas read today's date.
		expect(await note({ age: 'today() - at' }, false)).toBeUndefined();
	});

	it('says that it holds only the first items of a big file, and what that does to its totals', async () => {
		await render(ValueViewer, {
			value: [{ id: 1 }],
			part: { shown: 5000, total: 100001 },
			settings: {
				auiOptions: {},
				format: { locale: 'en' },
				theme: '',
				css: '',
				language: 'en',
				catalogs: { en: JSON.parse(enText) as Catalog }
			}
		});
		const said = document.querySelector('.au-part')!;
		expect(said.textContent).toContain(
			'Showing the first 5,000 of 100,001 items.'
		);
		expect(said.textContent).toContain(
			'Totals, charts and filters count only these items.'
		);
		// On paper too: the printed page holds no more of the file.
		expect(said.classList).not.toContain('screen-only');
		expect(said.querySelector('button')).toBeNull();
	});

	it('heads the printed page with its file’s name and where it was exported from, above the document', async () => {
		await render(ValueViewer, {
			value: [{ id: 1 }],
			printedName: 'orders.csv',
			settings: {
				auiOptions: {},
				format: { locale: 'en' },
				theme: '',
				css: '',
				language: 'en',
				catalogs: { en: JSON.parse(enText) as Catalog }
			}
		});
		// Always rendered, shown by print CSS: printing pauses the page, where no new block renders.
		const header = document.querySelector('header.printed')!;
		expect(header.querySelector('h1')!.textContent).toBe('orders.csv');
		expect(header.querySelector('.from')!.textContent.trim()).toBe(
			'Exported from Arbitrary UI'
		);
		const doc = document.querySelector('.au-root.viewer-root')!;
		expect(
			header.compareDocumentPosition(doc) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		// On screen the heading takes no room, its box's padding included.
		expect(doc.getBoundingClientRect().top).toBe(
			doc.parentElement!.getBoundingClientRect().top
		);
	});
});

describe('what an exported page says of its files', () => {
	it('shows each warning it carries above the value, and marks the key written twice', async () => {
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				title: 't',
				value: { a: 2 },
				auiOptions: {},
				format: { locale: 'en' },
				theme: '',
				css: '',
				language: 'en',
				catalogs: { en: JSON.parse(enText) as Catalog },
				fileName: 'twice.json',
				read: {
					misnamed: true,
					decoded: { by: 'guess', encoding: 'windows-1250' },
					duplicates: [{ path: [], key: 'a', count: 2 }],
					csvProblems: { longRows: [{ row: 0, line: 2, fields: 4 }] }
				}
			}
		);
		const page = new DOMParser().parseFromString(html, 'text/html');
		const app = document.createElement('div');
		app.id = APP_ID;
		const carried = page.getElementById(DOC_ID)!;
		document.body.append(app, carried);
		onTestFinished(() => {
			app.remove();
			carried.remove();
		});
		// The renderer's entry, as the page runs it.
		await import('./main');
		await expect
			.poll(() =>
				[...app.querySelectorAll('.banner')].map((b) => b.classList[0])
			)
			.toEqual(['au-misnamed', 'au-guessed-encoding', 'au-long-rows']);
		expect(app.textContent).toContain('line 2 (4 fields)');
		await expect.poll(() => app.querySelector('.au-repeated')).toBeTruthy();
	});
});
