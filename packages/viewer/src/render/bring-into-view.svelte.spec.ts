import { expect, it, onTestFinished, vi } from 'vitest';
import { bringIntoView } from './bring-into-view';
import { touchScreen } from './touch-testing';

/** Shows a search field `above` px down a long page, with what it found further down. */
function pageWithField(style: string, above: number) {
	const page = document.createElement('div');
	page.innerHTML = `<div style="height:${above}px"></div>
		<input style="display:block;height:24px;${style}" />
		<div style="height:50px"></div>
		<p style="margin:0;height:20px">Lisbon</p>
		<div style="height:3000px"></div>`;
	document.body.append(page);
	onTestFinished(() => {
		page.remove();
		scrollTo(0, 0);
	});
	return {
		field: page.querySelector('input')!,
		found: page.querySelector('p')!
	};
}

/** Leaves `top` to `bottom` of the page showing, as a phone's keyboard does in landscape. */
function keyboardLeaves(top: number, bottom: number) {
	const told = [
		vi.spyOn(visualViewport!, 'offsetTop', 'get').mockReturnValue(top),
		vi.spyOn(visualViewport!, 'height', 'get').mockReturnValue(bottom - top)
	];
	onTestFinished(() => told.forEach((spy) => spy.mockRestore()));
}

// The numbers are a phone's in landscape: its keyboard leaves 53 px, from 21 px down.
it.each([
	['sticks to the top', 'position:sticky;top:4px'],
	['scrolls with the page', '']
])(
	'keeps a field that %s where the keyboard leaves it showing',
	async (_, style) => {
		await touchScreen();
		const { field, found } = pageWithField(style, 36);
		field.focus({ preventScroll: true });
		scrollTo(0, 0);
		keyboardLeaves(21, 74);
		const before = field.getBoundingClientRect();
		expect(before.top).toBeGreaterThanOrEqual(21);
		bringIntoView(found, 'center');
		const after = field.getBoundingClientRect();
		expect(after.top).toBeGreaterThanOrEqual(21);
		expect(after.bottom).toBeLessThanOrEqual(74);
		// It goes toward the match as far as the field has room.
		expect(scrollY).toBeGreaterThan(0);
	}
);
