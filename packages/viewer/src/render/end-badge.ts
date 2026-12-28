/**
 * Keeps the badge at the end of a text clamped to two lines in sight. While the text and the badge fit, the
 * badge follows the last word, as the text's last inline element. Where they don't, it would go with the
 * hidden lines: `data-clipped` on the text pins it to the end of the second line, which leaves it room
 * (Primitive.svelte's styles). `under` says the column is too narrow for text beside it: the text keeps the first
 * line, the badge the second. An attribute, not state, as clamped.ts explains.
 */
const observer =
	typeof ResizeObserver === 'undefined'
		? undefined
		: new ResizeObserver((entries) => {
				const texts = entries.map(({ target }) => target as HTMLElement);
				// Measured as it flows by itself, whatever was found before, so the answer never depends on the last one.
				for (const el of texts) el.removeAttribute('data-clipped');
				const found = texts.map((el) => {
					if (el.scrollHeight <= el.clientHeight + 1) return undefined;
					const badge = (el.lastElementChild as HTMLElement).offsetWidth;
					const em = parseFloat(getComputedStyle(el).fontSize);
					return { badge, under: el.clientWidth - badge < LEAST * em };
				});
				texts.forEach((el, i) => {
					const at = found[i];
					if (!at) return;
					el.style.setProperty('--badge-width', `${at.badge}px`);
					el.setAttribute('data-clipped', at.under ? 'under' : 'beside');
				});
			});

/** Holds the least room worth writing in beside the badge, in the text's em: a few letters and the "…". */
const LEAST = 4;

/** Attaches to the clamped text whose last element is its badge. */
export function keepBadge(el: HTMLElement) {
	observer?.observe(el);
	return () => observer?.unobserve(el);
}
