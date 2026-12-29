import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import { cssForPage, scopedCss } from './web-css';
import './layout.css';

/** Names another site than the page's: the same server by another name, so a request to it is answered. */
const OTHER = location.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
const WEB = `${location.protocol}//${OTHER}:${location.port}`;

const webMedia = (on: boolean) => ({ sites: on ? ['*'] : [] });

// The specs before fill the browser's list of requests (250 by default), and a full list takes
// no more: an empty one would prove nothing.
beforeEach(() => {
	performance.setResourceTimingBufferSize(100_000);
	performance.clearResourceTimings();
});

/** Lists the page's requests whose address holds `mark`. */
const requested = (mark: string) =>
	performance
		.getEntriesByType('resource')
		.map((e) => e.name)
		.filter((n) => n.includes(mark));

const BOX = "content: ''; display: block; width: 4px; height: 4px;";

/** Builds a file's CSS naming web addresses each way CSS can, and one local image to show it applied. */
function fileCss(mark: string) {
	return `@import url(${WEB}/${mark}-import.css);
background-image: url(/${mark}-local.png);
--pic: url(${WEB}/${mark}-var.png);
border: 4px solid;
border-image: var(--pic) 1;
@media all {
	&::before { ${BOX} background-image: url("${WEB}/${mark}-media.png"); }
}
&::after { ${BOX} background-image: image-set('${WEB}/${mark}-set.png' 1x); }
@layer reader {
	& > *::before { ${BOX} background-image: u\\72l(${WEB}/${mark}-escaped.png); }
}
@supports (display: block) {
	& > *::after { ${BOX} background: /* a comment */ url(//${OTHER}:${location.port}/${mark}-relative.png) red; }
}
`;
}

const REMOTE = ['var', 'media', 'set', 'escaped', 'relative'] as const;

async function settled(mark: string) {
	await expect.poll(() => requested(`${mark}-local`)).toHaveLength(1);
	await new Promise((r) => setTimeout(r, 200));
}

describe("a file's CSS and the web", () => {
	it('loads nothing from the web, whatever sites are allowed, until the reader agrees, and then all of it', async () => {
		const mark = `css${Date.now()}`;
		const css = fileCss(mark);
		const fromWeb = () =>
			performance
				.getEntriesByType('resource')
				.map((e) => e.name)
				.filter((n) => n.startsWith(WEB));
		// The reader has no web media setting at all.
		const { rerender } = await render(Preview, {
			value: { name: 'Ada', city: 'Brno' },
			css
		});
		await settled(mark);
		expect(fromWeb()).toEqual([]);

		await rerender({ webMedia: webMedia(false) });
		await settled(mark);
		expect(fromWeb()).toEqual([]);
		const sheet = document.querySelector('style[data-arbitrary-ui="custom"]');
		expect(sheet?.textContent).not.toContain(OTHER);

		await rerender({ webMedia: webMedia(true) });
		await settled(mark);
		expect(fromWeb()).toEqual([]);

		await page.getByRole('button', { name: 'Show them' }).click();
		for (const form of REMOTE)
			await expect
				.poll(() => requested(`${mark}-${form}`), { timeout: 3000 })
				.not.toEqual([]);
	});

	/** Writes a rule that loads an image only where the data holds `secret`. */
	const probe = (mark: string, secret: string) =>
		`a[href*="${secret}"] { background-image: url(${WEB}/${mark}-${secret}.png); color: red; }`;
	const value = [{ link: 'https://shop.test/SECRET-1' }];
	const offers = () => [...document.querySelectorAll('.au-web-images')];

	it('can’t tell a site what the data holds, and says why it waits', async () => {
		const mark = `probe${Date.now()}`;
		await render(Preview, {
			value,
			css: probe(mark, 'SECRET-1') + probe(mark, 'SECRET-2'),
			webMedia: webMedia(true)
		});
		await expect.poll(() => offers().length).toBe(1);
		await new Promise((r) => setTimeout(r, 200));
		expect(requested(mark)).toEqual([]);
		expect(offers()[0].textContent).toContain(
			`The CSS that comes with this file loads images from ${OTHER}:${location.port}. Which images load can show that site`
		);
		// The rest of the rule applies meanwhile.
		const link = document.querySelector('a[href*="SECRET-1"]')!;
		expect(getComputedStyle(link).color).toBe('rgb(255, 0, 0)');
		await page.getByRole('button', { name: 'Show them' }).click();
		await expect
			.poll(() => requested(mark))
			.toEqual([`${WEB}/${mark}-SECRET-1.png`]);
		expect(offers()).toEqual([]);
	});

	it('waits again for a site the answer didn’t name', async () => {
		const mark = `later${Date.now()}`;
		const { rerender } = await render(Preview, {
			value,
			css: probe(mark, 'SECRET-1'),
			webMedia: webMedia(true)
		});
		await page.getByRole('button', { name: 'Show it' }).click();
		await expect.poll(() => requested(mark)).toHaveLength(1);
		await rerender({
			css: `${probe(mark, 'SECRET-1')} color: red; background-image: url(https://later.test/${mark}-x.png);`
		});
		await expect.poll(() => offers().length).toBe(1);
		expect(offers()[0].textContent).toContain('from later.test.');
		expect(offers()[0].textContent).not.toContain(OTHER);
		expect(requested(`${mark}-x`)).toEqual([]);
	});

	it('loads from an allowed site in a theme and in the host’s own CSS', async () => {
		const mark = `host${Date.now()}`;
		await render(Preview, {
			value,
			theme: `background-image: url(${WEB}/${mark}-theme.png);`,
			hostCss: probe(mark, 'SECRET-1'),
			webMedia: webMedia(true)
		});
		await expect
			.poll(() => requested(mark).sort())
			.toEqual([`${WEB}/${mark}-SECRET-1.png`, `${WEB}/${mark}-theme.png`]);
		expect(offers()).toEqual([]);
	});

	it('waits in a file a markdown document embeds, in the page’s one offer', async () => {
		const mark = `embed${Date.now()}`;
		const files: Record<string, string> = {
			'data.json': JSON.stringify(value),
			'data.css': probe(mark, 'SECRET-1')
		};
		await render(Preview, {
			value: parseMarkdown('# Hi\n\n[Data](data.json "embed")\n'),
			css: `background-image: url(${WEB}/${mark}-own.png);`,
			localFile: (path: string) =>
				Promise.resolve(path in files ? new Blob([files[path]]) : undefined),
			webMedia: webMedia(true)
		});
		await expect.poll(() => offers()[0]?.textContent).toContain('2 images');
		expect(offers()).toHaveLength(1);
		expect(requested(mark)).toEqual([]);
		await page.getByRole('button', { name: 'Show them' }).click();
		await expect
			.poll(() => requested(mark).sort())
			.toEqual([`${WEB}/${mark}-SECRET-1.png`, `${WEB}/${mark}-own.png`]);
	});
});

describe('scopedCss', () => {
	it.each([
		['first', '} .app { color: red; }'],
		['in the middle', '.a { color: red; } } .app { color: red; }'],
		['in a file half written', '.a { top: 0; } } .app { color: red; } .b { col']
	])('lets no rule out after an extra } %s', (_, css) => {
		for (const sites of [[], ['*']]) {
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(scopedCss('.scope', css, sites).css);
			expect(
				[...sheet.cssRules].map((r) => (r as CSSStyleRule).selectorText)
			).toEqual(['.scope']);
		}
	});
});

describe('cssForPage', () => {
	const off = (css: string) => cssForPage(`.au-root {\n${css}\n}`, []);

	it('keeps what names an allowed site, and drops what names another', () => {
		const out = cssForPage(
			`.a { background-image: url(https://img.example.invalid/a.png); }
			.b { background-image: url(https://track.example.test/p.gif); }`,
			['img.example.invalid']
		);
		expect(out).toContain('img.example.invalid');
		expect(out).not.toContain('track.example.test');
	});

	it('keeps relative paths, the page’s own site, data: and blob:', () => {
		const out = off(`background-image: url(img/a.png);
			--logo: url("/logo.svg");
			mask-image: url(data:image/png;base64,AAAA);
			list-style-image: url(blob:${location.origin}/1);
			cursor: url(${location.origin}/c.png), auto;`);
		for (const kept of [
			'img/a.png',
			'/logo.svg',
			'data:image/png',
			'blob:',
			'/c.png'
		])
			expect(out).toContain(kept);
	});

	it('keeps the rest of a rule whose address it drops', () => {
		const out = off(`color: red; background: url(${WEB}/a.png) blue;`);
		expect(out).not.toContain(OTHER);
		expect(out).toContain('color: red');
	});

	it('drops a web address behind a var() in a shorthand', () => {
		const out = off(
			`--c: red; color: blue; background: var(--c) url(${WEB}/a.png);`
		);
		expect(out).not.toContain(OTHER);
		expect(out).toContain('color: blue');
	});

	it('drops @property and @counter-style that name a web image', () => {
		const out = cssForPage(
			`@property --p { syntax: '<image>'; inherits: false; initial-value: url(${WEB}/p.png); }
			@counter-style pics { system: cyclic; symbols: url(${WEB}/s.png); }
			.a { color: red; }`,
			[]
		);
		expect(out).not.toContain(OTHER);
		expect(out).toContain('.a');
	});
});
