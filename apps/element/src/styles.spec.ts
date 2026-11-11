import { describe, expect, it } from 'vitest';
import { scoped } from './styles';

describe('scoped', () => {
	it("makes a page's :root the viewer's element, in every form the stylesheets write it", () => {
		expect(
			scoped(
				":root,:host{--a:1}:root[data-theme='dark'] &{--b:2}:root[data-fonts=system]{}"
			)
		).toBe(
			".au-page,:host{--a:1}.au-page[data-theme='dark'] &{--b:2}.au-page[data-fonts=system]{}"
		);
	});

	it('leaves names that only start with it', () => {
		expect(scoped('.x:root-ish{} --root:1')).toBe('.x:root-ish{} --root:1');
	});
});
