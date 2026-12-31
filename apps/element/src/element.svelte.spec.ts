import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	onTestFinished,
	vi
} from 'vitest';
import {
	ACME,
	signedKey,
	testSigner
} from '@arbitrary-ui/core/license/key-testing';
import {
	checkKeysWith,
	ArbitraryUiElement,
	type ShowInSourceDetail
} from './element';
import './main';
import { documentRules } from './styles';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { markedAll } from '@arbitrary-ui/viewer/render/find/find-testing';

// Gives the page rules of its own, some hostile: none of them may reach inside the tag, and the
// viewer's reset the tag carries (`@arbitrary-ui/viewer/render/reset.css`) may not reach out.
const HOSTILE = `
* { all: revert; }
body { font-family: Georgia, serif; }
table { border: 3px solid rgb(255, 0, 0); color: rgb(255, 0, 0); }
td { padding: 40px; }
`;

const ORDERS = [
	{ sku: 'A-1', price: 10 },
	{ sku: 'B-2', price: 20 }
];

let added: Element[] = [];
afterEach(() => {
	for (const e of added) e.remove();
	added = [];
});

function add<T extends Element>(e: T): T {
	document.body.append(e);
	added.push(e);
	return e;
}

function tag(attrs: Record<string, string> = {}) {
	const el = document.createElement('arbitrary-ui');
	for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
	return add(el);
}

const shadow = (el: ArbitraryUiElement) => el.shadowRoot!;
const rows = (el: ArbitraryUiElement) =>
	shadow(el).querySelectorAll('.au-table tbody tr').length;

/** Shows the orders in a tag with these attributes, and reads the line under them. */
function brandLine(attrs: Record<string, string>) {
	const el = tag(attrs);
	el.text = JSON.stringify(ORDERS);
	const line = () => shadow(el).querySelector<HTMLElement>('.au-brand');
	return { el, line, text: () => line()?.textContent?.trim() };
}

it('keeps nothing in the page’s storage, whatever the reader picks', async () => {
	localStorage.clear();
	const el = tag({ view: 'structure' });
	el.text = JSON.stringify(ORDERS);
	const objects = () =>
		[...shadow(el).querySelectorAll('button')].find(
			(b) => b.textContent?.trim() === t('structure.modeObjects')
		);
	await expect.poll(objects).toBeTruthy();
	objects()!.click();
	await expect.poll(() => objects()?.getAttribute('aria-pressed')).toBe('true');
	expect(
		Object.keys(localStorage).filter((k) => k.includes('arbitrary-ui'))
	).toEqual([]);
});

describe('<arbitrary-ui> with orders set as its text', () => {
	const text = JSON.stringify(ORDERS);
	let el: ArbitraryUiElement;
	beforeAll(() => {
		el = document.createElement('arbitrary-ui');
		document.body.append(el);
		el.text = text;
	});
	afterAll(() => el.remove());

	it('tells the page where an Alt+clicked value sits in the text', async () => {
		await expect.poll(() => rows(el)).toBe(2);
		const heard: ShowInSourceDetail[] = [];
		document.addEventListener('show-in-source', (e) =>
			heard.push((e as CustomEvent<ShowInSourceDetail>).detail)
		);
		const cell = [...shadow(el).querySelectorAll('.au-td')].find(
			(td) => td.textContent?.trim() === 'B-2'
		)!;
		cell.dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				cancelable: true,
				composed: true,
				altKey: true
			})
		);
		expect(heard).toHaveLength(1);
		expect(text.slice(heard[0].range!.start, heard[0].range!.end)).toContain(
			'"B-2"'
		);
		expect(heard[0].path).toEqual([1, 'sku']);
	});

	// After the test above, which leaves the orders shown.
	it('shows the JSON set on it as a table, and again when the text changes', async () => {
		await expect.poll(() => rows(el)).toBe(2);
		el.text = JSON.stringify([...ORDERS, { sku: 'C-3', price: 30 }]);
		await expect.poll(() => rows(el)).toBe(3);
		el.value = [
			{ sku: 'D-4', price: 4 },
			{ sku: 'E-5', price: 5 }
		];
		await expect.poll(() => rows(el)).toBe(2);
	});
});

describe('<arbitrary-ui>', () => {
	it('searches the part a select option shows, and marks what it finds there', async () => {
		const el = tag();
		el.options = { $: { select: '$.orders' } };
		el.text = JSON.stringify({
			shop: 'Brno shop',
			orders: [
				{ id: 1, city: 'Brno' },
				{ id: 2, city: 'Ostrava' }
			]
		});
		await expect.poll(() => rows(el)).toBe(2);
		shadow(el)
			.querySelector<HTMLButtonElement>(
				`button[aria-label="${t('find.open')}"]`
			)!
			.click();
		const input = await vi.waitUntil(() =>
			shadow(el).querySelector<HTMLInputElement>('.au-find input[type=search]')
		);
		input.value = 'brno';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		// The shop's name is outside the part: the one match is the first order's city.
		await expect
			.poll(markedAll)
			.toEqual([JSON.stringify(['orders', 0, 'city'])]);
	});

	it('keeps the reader’s sort when its value is set again, and starts another name anew', async () => {
		const el = tag();
		el.value = ORDERS;
		const sku = () =>
			[...shadow(el).querySelectorAll('thead th')].find((h) =>
				h.textContent.trim().startsWith('SKU')
			);
		await expect.poll(sku).toBeTruthy();
		sku()!.querySelector('button')!.click();
		await expect.poll(() => sku()?.ariaSort).toBe('ascending');
		el.value = [{ sku: 'D-4', price: 4 }, ...ORDERS];
		await expect.poll(() => rows(el)).toBe(3);
		expect(sku()?.ariaSort).toBe('ascending');
		expect(
			shadow(el).querySelector('.au-table tbody tr')?.textContent
		).toContain('A-1');
		el.name = 'other.json';
		await expect.poll(() => sku()?.ariaSort).not.toBe('ascending');
	});

	it('takes options as written in an aui file, labels in its language', async () => {
		const el = tag({ lang: 'cs' });
		el.options = {
			sku: { label: { en: 'Code', cs: 'Kód' } },
			price: { label: 'Price' }
		};
		el.text = JSON.stringify(ORDERS);
		const headings = () =>
			[...shadow(el).querySelectorAll('.au-table thead th')].map((th) =>
				th.textContent?.trim()
			);
		await expect.poll(headings).toEqual(['Kód', 'Price']);
		el.lang = 'de';
		await expect.poll(headings).toEqual(['Code', 'Price']);
	});

	it('logs a mask in its options that hides nothing, once, and shows the page’s readers no note', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		onTestFinished(() => warn.mockRestore());
		const el = tag();
		el.options = { prise: { mask: 'redact' }, sku: { mask: 'redact' } };
		el.text = JSON.stringify(ORDERS);
		await expect.poll(() => rows(el)).toBe(2);
		el.text = JSON.stringify([...ORDERS, { sku: 'C-3', price: 30 }]);
		await expect.poll(() => rows(el)).toBe(3);
		expect(warn.mock.calls).toEqual([
			[
				'<arbitrary-ui> options: the mask on "prise" hides nothing: nothing in the document has that name or place. Did you mean "price"?'
			]
		]);
		expect(shadow(el).querySelector('.au-mask-unused')).toBeNull();
	});

	it('flags values that break the schema set on it, and takes its titles', async () => {
		const el = tag();
		el.schema = {
			type: 'array',
			items: {
				properties: {
					sku: { title: 'Code' },
					price: { type: 'number', maximum: 15 }
				}
			}
		};
		el.text = JSON.stringify(ORDERS);
		await expect
			.poll(() =>
				[...shadow(el).querySelectorAll('.au-table thead th')].map((th) =>
					th.textContent?.trim()
				)
			)
			.toContain('Code');
		await expect
			.poll(() => shadow(el).querySelectorAll('.au-td.au-invalid').length)
			.toBe(1);
	});

	it('takes over the data a page set before the tag was defined, as a module script runs after the page', async () => {
		const el = add(document.createElement('arbitrary-ui-late'));
		Object.assign(el, {
			text: JSON.stringify(ORDERS),
			options: { sku: { label: 'Code' } }
		});
		customElements.define(
			'arbitrary-ui-late',
			class extends ArbitraryUiElement {}
		);
		const late = el as ArbitraryUiElement;
		await expect.poll(() => rows(late)).toBe(2);
		expect(
			late.shadowRoot!.querySelector('.au-table thead th')?.textContent?.trim()
		).toBe('Code');
	});

	it('compares the files set on it, and says where an Alt+click is without a place in a text the page never wrote', async () => {
		const el = tag();
		el.files = [
			{ name: 'en.json', text: '{"save": "Save", "quit": "Quit"}' },
			{ name: 'cs.json', text: '{"save": "Uložit"}' }
		];
		await expect
			.poll(() =>
				[...shadow(el).querySelectorAll('.au-table thead th')].map((th) =>
					th.textContent?.trim()
				)
			)
			.toEqual(['Key', 'English (en)', 'Czech (cs)']);

		el.files = [
			{ name: 'monday.json', text: JSON.stringify(ORDERS) },
			{ name: 'tuesday.json', text: JSON.stringify(ORDERS.slice(1)) }
		];
		const heard: ShowInSourceDetail[] = [];
		el.addEventListener('show-in-source', (e) =>
			heard.push((e as CustomEvent<ShowInSourceDetail>).detail)
		);
		// Two lists of the same records compare row by row: the one Tuesday lacks is marked.
		const sku = () =>
			shadow(el).querySelector<HTMLElement>('[data-path=\'["A-1","sku"]\']');
		await expect.poll(sku).not.toBeNull();
		sku()!.dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				cancelable: true,
				composed: true,
				altKey: true
			})
		);
		// A place in the text the files make together would mean nothing to the page: no range.
		expect(heard).toEqual([{ path: ['A-1', 'sku'] }]);
	});

	it('reads one file set with its aui file by its name: markdown, its block labeled', async () => {
		const el = tag();
		el.files = [
			{ name: 'notes.md', text: '# Notes\n\n```csv #codes\ncode\nA\n```\n' },
			{
				name: 'notes.aui.json',
				text: '{"$.blocks.codes[].code": {"label": "Code"}}'
			}
		];
		await expect
			.poll(() => shadow(el).querySelector('h1')?.textContent)
			.toBe('Notes');
		expect(
			shadow(el).querySelector('.au-table thead th')?.textContent?.trim()
		).toBe('Code');
	});

	it('brings a value into view by its path or a place in its text, asked before it shows too', async () => {
		const el = tag();
		const items = Array.from({ length: 200 }, (_, i) => ({
			sku: `S-${i}`,
			qty: i
		}));
		const text = JSON.stringify(items);
		el.text = text;
		// Asked in the same task the text is set in: the view shows a microtask later.
		el.reveal([150, 'sku']);
		const flashed = () =>
			shadow(el).querySelector<HTMLElement>('.au-flash')?.dataset.path;
		await expect.poll(flashed).toBe(JSON.stringify([150, 'sku']));

		el.revealAt(text.indexOf('"S-42"'));
		await expect.poll(flashed).toBe(JSON.stringify([42, 'sku']));
	});

	it('shows keys as written, and the outline, when its attributes say so', async () => {
		const el = tag({ keys: 'names' });
		el.text = JSON.stringify([
			{ sku: 'A-1', unit_price: 1 },
			{ sku: 'B-2', unit_price: 2 }
		]);
		await expect
			.poll(() =>
				[...shadow(el).querySelectorAll('.au-table thead th')].map((th) =>
					th.textContent?.trim()
				)
			)
			.toEqual(['sku', 'unit_price']);
		el.setAttribute('view', 'outline');
		await expect
			.poll(() => shadow(el).querySelector('.au-outline'))
			.not.toBeNull();
	});

	it('adds its fonts to the document, but none of a family the page declares itself', () => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`
			@font-face { font-family: 'Inter Variable'; src: url(a.woff2); }
			@font-face { font-family: "JetBrains Mono Variable"; src: url(b.woff2); }
			@property --x { syntax: '*'; inherits: false; }
			.cell { color: red; }
		`);
		const families = (rules: string[]) =>
			rules.map((r) => /font-family: "?([^";]+)/.exec(r)?.[1] ?? r.slice(0, 9));
		expect(families(documentRules(sheet.cssRules))).toEqual([
			'Inter Variable',
			'JetBrains Mono Variable',
			'@property'
		]);
		expect(
			families(documentRules(sheet.cssRules, new Set(['Inter Variable'])))
		).toEqual(['JetBrains Mono Variable', '@property']);
	});

	it("keeps the page's styles out and its own in", async () => {
		const style = add(document.createElement('style'));
		style.textContent = HOSTILE;
		document.head.append(style);
		const outside = add(document.createElement('table'));
		outside.innerHTML = '<tr><td>page</td></tr>';
		const heading = add(document.createElement('h1'));
		heading.textContent = 'page';
		const pageStyles = () => [
			getComputedStyle(outside.querySelector('td')!).paddingTop,
			getComputedStyle(heading).fontSize,
			getComputedStyle(heading).fontFamily,
			getComputedStyle(document.body).margin,
			getComputedStyle(document.body).lineHeight
		];
		const before = pageStyles();

		const el = tag();
		el.text = JSON.stringify(ORDERS);
		await expect.poll(() => rows(el)).toBe(2);

		const table = shadow(el).querySelector('.au-table')!;
		const cell = shadow(el).querySelector<HTMLElement>('.au-td')!;
		expect(getComputedStyle(table).borderTopWidth).not.toBe('3px');
		expect(getComputedStyle(cell).color).not.toBe('rgb(255, 0, 0)');
		expect(getComputedStyle(cell).paddingTop).not.toBe('40px');
		// Inherited through the tag unless the view starts afresh.
		expect(getComputedStyle(cell).fontFamily).not.toContain('Georgia');

		// The reset would zero cells' padding, shrink headings to the text's size, set the font.
		expect(pageStyles()).toEqual(before);
		expect(before[0]).toBe('40px');
	});

	it("keeps its color scheme on itself: the page's html keeps its own", async () => {
		document.documentElement.dataset.colorScheme = 'page-own';
		try {
			const el = tag({ dark: '', theme: 'paper' });
			el.text = JSON.stringify(ORDERS);
			await expect.poll(() => rows(el)).toBe(2);
			const page = shadow(el).querySelector<HTMLElement>('.au-page')!;
			expect(page.dataset.colorScheme).toBe('dark');
			expect(document.documentElement.dataset.colorScheme).toBe('page-own');
			// The theme's stylesheet goes inside, where it reaches the view.
			expect(
				shadow(el).querySelector('style[data-arbitrary-ui="theme"]')
			).not.toBeNull();
			expect(
				document.head.querySelector('style[data-arbitrary-ui]')
			).toBeNull();

			const dark = getComputedStyle(page).backgroundColor;
			el.removeAttribute('dark');
			el.setAttribute('light', '');
			await expect.poll(() => page.dataset.colorScheme).toBe('light');
			expect(getComputedStyle(page).backgroundColor).not.toBe(dark);
		} finally {
			delete document.documentElement.dataset.colorScheme;
		}
	});

	it("takes a theme file of the page's own as its css, dark values included", async () => {
		const el = tag({ light: '' });
		el.css = `
			& { --color-accent: #0b5cad; }
			:root[data-color-scheme='dark'] & { --color-accent: #6fb0f0; }
		`;
		el.text = JSON.stringify(ORDERS);
		await expect.poll(() => rows(el)).toBe(2);
		const root = shadow(el).querySelector<HTMLElement>('.au-root')!;
		const accent = () =>
			getComputedStyle(root).getPropertyValue('--color-accent').trim();
		expect(accent()).toBe('#0b5cad');
		el.removeAttribute('light');
		el.setAttribute('dark', '');
		await expect.poll(accent).toBe('#6fb0f0');
	});

	it('keeps its own line when brand attributes come without a license key, and says why', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		try {
			const { text } = brandLine({ brand: 'Acme Inspector', 'no-brand': '' });
			await expect.poll(text).toBe('Arbitrary UI');
			expect(warn).toHaveBeenCalledWith(
				expect.stringContaining('need a valid license key')
			);
		} finally {
			warn.mockRestore();
		}
	});

	it("ends with the brand its attributes name, or none, under a valid license key; one bound to other sites works on the reader's own machine", async () => {
		const signer = await testSigner();
		checkKeysWith(signer.publicKey);
		try {
			const key = await signedKey(
				{ ...ACME, expires: '2999-12-31', sites: ['acme.example'] },
				signer.pair.privateKey
			);
			const { el, line, text } = brandLine({
				brand: 'Acme Inspector',
				'brand-link': 'https://acme.example/',
				'license-key': key
			});
			await expect.poll(text).toBe('Acme Inspector');
			expect(line()!.querySelector('a')!.href).toBe('https://acme.example/');
			el.removeAttribute('brand');
			await expect.poll(text).toBe('Arbitrary UI · Acme Inc.');
			el.setAttribute('no-brand', '');
			await expect.poll(line).toBeNull();
		} finally {
			checkKeysWith(undefined);
		}
	});

	it('fills the window from a small box in the page, and gives it back', async () => {
		const box = add(document.createElement('div'));
		box.style.cssText = 'width: 300px; height: 150px; overflow: hidden';
		const el = tag();
		box.append(el);
		el.text = JSON.stringify(ORDERS);
		await expect.poll(() => rows(el)).toBe(2);
		const button = () =>
			shadow(el).querySelector<HTMLButtonElement>(
				'.au-doc-tools button[aria-pressed]'
			)!;
		button().click();
		// Polled: the overlay grows in over a short animation before it fills the window.
		await expect
			.poll(() => {
				const r = shadow(el)
					.querySelector('.au-maximized')
					?.getBoundingClientRect();
				return r && [r.width, r.height];
			})
			.toEqual([innerWidth, innerHeight]);
		button().click();
		await expect
			.poll(() => shadow(el).querySelector('.au-maximized'))
			.toBeNull();
	});
});

describe('files the document names', () => {
	it('are asked for by their path from its folder, and never outside it', async () => {
		const el = tag();
		const asked: string[] = [];
		el.localFile = (path) => {
			asked.push(path);
			return Promise.resolve(undefined);
		};
		el.name = 'notes.md';
		const paths = [
			'../../secret.png',
			'%2e%2e/secret.png',
			'img/../../secret.png',
			'C:/secret.png',
			'/root.png',
			'img/../beside.png',
			'last.png'
		];
		el.text = paths.map((p) => `![x](${p})\n`).join('\n');
		await expect.poll(() => asked).toContain('last.png');
		expect(asked.toSorted()).toEqual(['beside.png', 'last.png', 'root.png']);
	});
});
