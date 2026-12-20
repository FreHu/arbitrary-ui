// Holds the descent note's reserved room (Descent.svelte's .note-room) to the note's real height:
// the room's heights are measured, so a change to the note or its options that makes it taller
// would make everything under it jump when it loads.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '@arbitrary-ui/shipped/layout.css';
import './site.css';
import './house.css';
import Descent from './Descent.svelte';

/** Holds the start of the last record's quote, which the note shows cut: the records are drawn once it shows. */
const LAST_QUOTE = 'There was no man';

/** Names the tag's script as source: specs don't have the build the site serves from /embed/. */
const { TAG_SOURCE } = vi.hoisted(() => ({
	TAG_SOURCE: '/apps/element/src/main.ts'
}));

vi.mock('./tag', async (original) => ({
	...(await original<typeof import('./tag')>()),
	loadTag: async () => {
		// By address, not by module: imported, the tag's own types for <arbitrary-ui> would meet the
		// site's (tag.ts) in the type check.
		await import(/* @vite-ignore */ TAG_SOURCE);
		await customElements.whenDefined('arbitrary-ui');
	}
}));

/** Gives the note's own height, without the stretch to its room: its bar and its page. */
const naturalHeight = (box: Element) =>
	Array.from(box.children).reduce(
		(sum, child) => sum + child.getBoundingClientRect().height,
		0
	);

/**
 * Gives the tag's shadow root the components' styles. The tag's build injects them there
 * (`css: 'injected'`); from source, as specs load it, they go into the document's head, where
 * they don't reach its cards. Svelte scopes each by its own class, so all of them may go in.
 */
function styleTag(box: Element) {
	const root = box.querySelector('arbitrary-ui')?.shadowRoot;
	if (!root) return;
	const css = Array.from(document.querySelectorAll('style'))
		.map((s) => s.textContent)
		.join('\n');
	if (shared.get(root) === css) return;
	shared.set(root, css);
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	const own = root.adoptedStyleSheets.filter((s) => !copies.has(s));
	copies.add(sheet);
	root.adoptedStyleSheets = [...own, sheet];
}
const shared = new WeakMap<ShadowRoot, string>();
const copies = new WeakSet<CSSStyleSheet>();

describe('the descent note', () => {
	afterEach(() => page.viewport(1400, 1000));

	it.each([390, 700, 1000, 1440])(
		'fits the room kept for it at %i px',
		async (width) => {
			await page.viewport(width, 900);
			const { container } = await render(Descent);
			const room = container.querySelector('.note-room')!;
			room.scrollIntoView();
			const box = await vi.waitUntil(
				() => container.querySelector('#opened .note-box'),
				{ timeout: 15_000 }
			);
			// Drawn once the last record shows and the height holds still for a while.
			let last = 0;
			let stillFor = 0;
			await expect
				.poll(
					() => {
						styleTag(box);
						const text =
							box.querySelector('arbitrary-ui')?.shadowRoot?.textContent ?? '';
						const now = naturalHeight(box);
						stillFor =
							text.includes(LAST_QUOTE) && now === last ? stillFor + 1 : 0;
						last = now;
						return stillFor >= 3;
					},
					{ interval: 300 }
				)
				.toBe(true);
			expect(last).toBeLessThanOrEqual(
				parseFloat(getComputedStyle(room).minHeight)
			);
		}
	);
});
