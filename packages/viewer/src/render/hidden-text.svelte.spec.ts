import { describe, expect, it } from 'vitest';
import Preview from './Preview.svelte';
import { openHeadings, renderView, show, showMarkdown } from './table-testing';

/** Builds a string from code points, so the spec holds no character a reader can't see. */
const u = (...codes: number[]) => String.fromCodePoint(...codes);

const RLO = u(0x202e);
const ZWSP = u(0x200b);
const spoofed = `invoice_${RLO}fdp.exe`;
const paypal = `p${u(0x0430)}ypal.com`;

const badges = () =>
	[...document.querySelectorAll<HTMLElement>('.au-hidden-char')].map(
		(m) => m.dataset.abbr
	);

describe('characters a reader cannot see', () => {
	it('are marked in cells and headings, and the text keeps them', async () => {
		await show([
			{ file: spoofed, [`na${ZWSP}me`]: 'a' },
			{ file: paypal, [`na${ZWSP}me`]: 'b' }
		]);
		await expect.poll(badges).toEqual(['ZWSP', 'RLO']);

		const cell = document
			.querySelector('.au-hidden-char')!
			.closest('.au-td, th')!;
		expect(cell.tagName).toBe('TH');
		const spoofCell = [...document.querySelectorAll('.au-td')].find((td) =>
			td.querySelector('[data-abbr="RLO"]')
		)!;
		// Copying the cell copies what the data holds, not the badge's name.
		expect(spoofCell.textContent.trim()).toBe(spoofed);
		// The override acts on nothing past its own mark: the name reads in the order it is written.
		const mark = spoofCell.querySelector<HTMLElement>('.au-hidden-char')!;
		expect(getComputedStyle(mark).unicodeBidi).toBe('isolate');

		const look = document.querySelector<HTMLElement>('.au-lookalike')!;
		expect(look.textContent).toBe(u(0x0430));
	});

	it('are marked in an object’s keys', async () => {
		await renderView(Preview, {
			value: { [`to${ZWSP}tal`]: 1, note: `a${ZWSP}b` },
			auiOptions: {},
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await expect.poll(badges).toEqual(['ZWSP', 'ZWSP']);
		expect(
			document.querySelector('.au-hidden-char')!.closest('dt')
		).not.toBeNull();
	});

	it('leave text a format wrote alone', async () => {
		// French groups thousands with a narrow no-break space; the data's text has none.
		await show(
			[
				{ id: 'a', amount: '1234567.5' },
				{ id: 'b', amount: '2345678.25' }
			],
			{},
			{ locale: 'fr-FR', timeZone: 'UTC' }
		);
		await expect
			.poll(() => document.querySelector('tbody')?.textContent ?? '')
			.toContain(u(0x202f));
		expect(document.querySelector('.au-odd-space')).toBeNull();
	});
});

describe('characters a reader cannot see, in markdown and code', () => {
	// The Trojan Source trick: what reads as a comment is inside the string.
	const [LRI, PDI] = [u(0x2066), u(0x2069)];
	const code = `const access = "user${RLO} ${LRI}// admin only${PDI} ${LRI}";`;

	it('are marked in its text, its headings, its outline and its code blocks', async () => {
		await showMarkdown(
			[
				'# Payments',
				`## Pay ${paypal}`,
				`Open ${spoofed} first.`,
				'## Second',
				'## Third',
				'## Fourth',
				'```js',
				code,
				'```'
			].join('\n\n')
		);
		// Each block of the file is its own .au-markdown.
		const article = () => document.querySelector('.au-markdown-doc');
		await expect
			.poll(
				() =>
					article()?.querySelectorAll('p .au-hidden-char[data-abbr="RLO"]')
						.length
			)
			.toBe(1);
		expect(article()!.querySelector('h2 .au-lookalike')).not.toBeNull();
		await expect
			.poll(() => {
				openHeadings();
				return document.querySelector('.au-heading-entry .au-lookalike');
			})
			.not.toBeNull();

		const pre = article()!.querySelector('pre')!;
		// Still colored, and copying the block copies what the file holds.
		expect(pre.querySelector('.au-hidden-char')).not.toBeNull();
		expect(pre.querySelectorAll('span').length).toBeGreaterThan(3);
		expect(pre.textContent).toContain(code);
		// The tooltip is the viewer's, not the browser's title.
		const mark = article()!.querySelector<HTMLElement>('p .au-hidden-char')!;
		expect(mark.title).toBe('');
		expect(mark.dataset.tooltip).toContain('U+202E');
	});

	it('are marked in a value shown as code', async () => {
		await renderView(Preview, {
			value: { orders: [{ file: spoofed }, { file: 'b.pdf' }] },
			auiOptions: { '$.orders': { view: 'code' } },
			format: { locale: 'en-US', timeZone: 'UTC' }
		});
		await expect
			.poll(() => document.querySelector('pre [data-abbr="RLO"]'))
			.not.toBeNull();
	});
});
