// The hero's dots show their frame: a click or the arrow keys pick one and stop the stepping, while
// a click on the picture or the link under it goes to the live demo.
import { describe, expect, it } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import HeroFrames from './HeroFrames.svelte';
import { HERO_FRAMES, STILL } from './hero-frames';

const dots = () => [
	...document.querySelectorAll<HTMLButtonElement>('.progress button')
];
const shown = () =>
	document.querySelector('.step.shown img')?.getAttribute('alt');
const current = () =>
	dots().find((d) => d.getAttribute('aria-current') === 'true')?.ariaLabel;

/** Lists the frames in the order the dots show them: the still first. */
const first = HERO_FRAMES.findIndex((f) => f.name === STILL);
const ORDER = [...HERO_FRAMES.slice(first), ...HERO_FRAMES.slice(0, first)];

describe('the hero’s dots', () => {
	it('show their frame on a click, and the page stays put', async () => {
		await page.viewport(1300, 900);
		await render(HeroFrames);
		expect(dots().map((d) => d.ariaLabel)).toEqual(ORDER.map((f) => f.caption));
		const before = location.hash;
		await userEvent.click(dots()[2]);
		await expect.poll(shown).toBe(ORDER[2].alt);
		expect(current()).toBe(ORDER[2].caption);
		expect(location.hash).toBe(before);
		// The picture and the link still go to the demo.
		expect(document.querySelector('a.window')?.getAttribute('href')).toBe(
			'#demo'
		);
		expect(
			page.getByRole('link', { name: 'Try more examples below' }).element()
		).toBeTruthy();
	});

	it('move between frames with the arrow keys, one stop in the tab order', async () => {
		await render(HeroFrames);
		expect(dots().filter((d) => d.tabIndex === 0)).toHaveLength(1);
		dots()[0].focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(current).toBe(ORDER[1].caption);
		expect(document.activeElement).toBe(dots()[1]);
		await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
		await expect.poll(current).toBe(ORDER.at(-1)!.caption);
		expect(shown()).toBe(ORDER.at(-1)!.alt);
	});

	it('show every frame to a reader who asked for less motion, without a fade', async () => {
		await page.viewport(1300, 900);
		const session = cdp() as unknown as {
			send: (method: string, params: object) => Promise<unknown>;
		};
		const motion = (value: string) =>
			session.send('Emulation.setEmulatedMedia', {
				features: [{ name: 'prefers-reduced-motion', value }]
			});
		await motion('reduce');
		try {
			await render(HeroFrames);
			await expect
				.element(page.getByRole('button', { name: ORDER[1].caption }))
				.toBeVisible();
			await userEvent.click(dots()[1]);
			await expect.poll(shown).toBe(ORDER[1].alt);
			const step = document.querySelector('.step.shown')!;
			expect(getComputedStyle(step).transitionDuration).toBe('0s');
		} finally {
			await motion('');
		}
	});
});
