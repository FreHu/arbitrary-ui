import { describe, expect, it } from 'vitest';
import { examples } from '@arbitrary-ui/examples';
import { exampleType } from './example-type';

const typeOf = (id: string) =>
	exampleType(examples().find((e) => e.id === id)!);

describe("an example's badge", () => {
	it('says diff where the page compares, wherever the files sit', () => {
		expect(typeOf('order-does-not-count')).toBe('diff');
		// One file in the comparisons, which opens as its languages side by side.
		expect(typeOf('translations')).toBe('diff');
		expect(typeOf('arbitrary-ui-translations')).toBe('diff');
	});
	it("says the extension a folder's data files share, where nothing is compared", () => {
		expect(typeOf('labels-in-three-languages')).toBe('json');
	});
	it("leaves a single file's badge to its name", () => {
		expect(typeOf('orders')).toBeUndefined();
	});
});
