// Values below their rows, each beside its label: the label is muted, the value is not. A comparison's
// descriptions stay muted. In light and dark.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NOTE_COLUMN } from '@arbitrary-ui/core/infer/shape';
import { show, table } from '../table-testing';

/** Reads the colors of a role as the page computes them. */
function role(name: string) {
	const probe = document.createElement('span');
	probe.style.color = `var(--color-${name})`;
	table().closest('.au-root')!.append(probe);
	const { color } = getComputedStyle(probe);
	probe.remove();
	return color;
}
/** Reads the colors of a column's label and text under the first row; no label where none shows. */
function colors(column: string) {
	const field = [
		...table().querySelectorAll<HTMLElement>('.au-detail .details > [data-key]')
	].find((el) => el.dataset.key === column)!;
	const color = (el: Element | null) => el && getComputedStyle(el).color;
	return [
		color(field.querySelector('.detail-label')),
		color(field.querySelector('.detail-value .au-text'))
	];
}
const below = { detail: true };

describe.each(['light', 'dark'])('values below their row, %s', (scheme) => {
	const root = document.documentElement;
	let before: string | undefined;
	beforeEach(() => {
		before = root.dataset.colorScheme;
		root.dataset.colorScheme = scheme;
	});
	afterEach(() => {
		root.dataset.colorScheme = before;
	});

	it('stand out from their labels in a comparison, its descriptions do not', async () => {
		await show(
			{ cs: { about: 'O této stránce' }, en: { about: 'About this page' } },
			{ about: { description: 'Names the help card.' }, cs: below, en: below }
		);
		const [muted, ink] = [role('muted'), role('ink')];
		expect(muted).not.toBe(ink);
		expect(colors('cs')).toEqual([muted, ink]);
		expect(colors('en')).toEqual([muted, ink]);
		expect(colors(NOTE_COLUMN)).toEqual([muted, muted]);
	});

	it('stand out from their labels in any table', async () => {
		await show(
			[
				{ id: 1, comment: 'Left at the desk', reply: 'Picked up, thanks' },
				{ id: 2, comment: 'Sent back', reply: 'Nobody was in' }
			],
			{ comment: below, reply: below }
		);
		expect(colors('comment')).toEqual([role('muted'), role('ink')]);
	});
});
