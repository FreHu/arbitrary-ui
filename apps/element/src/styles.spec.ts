import { describe, expect, it } from 'vitest';
import { familyName, scoped } from './styles';

describe('familyName', () => {
	it('reads a family as written, quoted either way or not', () => {
		expect(familyName('"Inter Variable"')).toBe('Inter Variable');
		expect(familyName(" 'Inter Variable' ")).toBe('Inter Variable');
		expect(familyName('Georgia')).toBe('Georgia');
	});
});

describe('scoped', () => {
	it("makes a page's :root the viewer's element, in every form the stylesheets write it", () => {
		expect(
			scoped(
				":root,:host{--a:1}:root[data-color-scheme='dark'] &{--b:2}:root[data-fonts=system]{}"
			)
		).toBe(
			".au-page,:host{--a:1}.au-page[data-color-scheme='dark'] &{--b:2}.au-page[data-fonts=system]{}"
		);
	});

	it('leaves names that only start with it', () => {
		expect(scoped('.x:root-ish{} --root:1')).toBe('.x:root-ish{} --root:1');
	});
});
