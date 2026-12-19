import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Preview from './Preview.svelte';
import { addressesIn, cssForPage } from './web-css';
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
}
@font-face { font-family: Web-${mark}; src: url(${WEB}/${mark}-font.woff2); }
.au-root {
	font-family: Web-${mark}, sans-serif;`;
}

const REMOTE = ['var', 'media', 'set', 'escaped', 'relative', 'font'] as const;

async function settled(mark: string) {
	await expect.poll(() => requested(`${mark}-local`)).toHaveLength(1);
	await document.fonts.ready;
	await new Promise((r) => setTimeout(r, 200));
}

describe("a file's CSS and the web", () => {
	it('loads nothing from the web while web media is unset or off, and all of it once on', async () => {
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
		for (const form of REMOTE)
			await expect
				.poll(() => requested(`${mark}-${form}`), { timeout: 3000 })
				.not.toEqual([]);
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

	it('leaves CSS as written once web media is on', () => {
		const css = `background: u\\72l(${WEB}/a.png);`;
		expect(cssForPage(css, ['*'])).toBe(css);
	});
});

describe('addressesIn', () => {
	it('reads url() and strings as CSS does: escapes, comments, quotes', () => {
		expect(
			addressesIn(
				`u\\72l( a.png ) URL('b\\2e png') /* url(c.png) */ "d\\
e" image-set("f" 1x) \\75 rl(g)`
			)
		).toEqual(['a.png', 'b.png', 'de', 'f', 'g']);
	});
});
