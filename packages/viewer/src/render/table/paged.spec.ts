import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { Paged } from './paged.svelte';

/** Pages `count` items with `options`, 25 to a page unless they say otherwise. */
function paged(count: number, options?: FieldOptions, defaultSize = 25) {
	return new Paged({
		fieldOptions: () => options,
		defaultSize: () => defaultSize,
		count: () => count,
		format: (n) => n.toLocaleString('en-US')
	});
}

const range = (first: string, last: string, total: string) =>
	t('table.range', { first, last, total });

describe('Paged', () => {
	it("starts at the view's default size, or the size the options give", () => {
		expect(paged(100).size).toBe(25);
		expect(paged(100, undefined, 100).size).toBe(100);
		expect(paged(100, { pageSize: 10 }, 100).size).toBe(10);
	});

	it('offers the usual sizes, and a size of its own among them in order', () => {
		expect(paged(100).sizes).toEqual([10, 25, 50, 100]);
		expect(paged(100, { pageSize: 30 }).sizes).toEqual([10, 25, 30, 50, 100]);
	});

	it('counts the pages, at least one', () => {
		expect(paged(1200).count).toBe(48);
		expect(paged(26).count).toBe(2);
		expect(paged(0).count).toBe(1);
	});

	it('shows the page asked for, and its items', () => {
		const p = paged(60, { pageSize: 25 });
		const items = Array.from({ length: 60 }, (_, i) => i);
		p.page = 1;
		expect(p.start).toBe(25);
		expect(p.slice(items)).toEqual(items.slice(25, 50));
		p.page = 2;
		expect(p.slice(items)).toEqual(items.slice(50));
	});

	it('shows the last page when the one asked for is past it', () => {
		const p = paged(60);
		p.page = 9;
		expect(p.current).toBe(2);
		expect(p.start).toBe(50);
	});

	it('follows a size the reader picks', () => {
		const p = paged(1200);
		p.size = 100;
		expect(p.count).toBe(12);
		p.page = 1;
		expect(p.rangeText).toBe(range('101', '200', '1,200'));
	});

	it('hands a size picked to the host as a choice, the default as none; a lasting size is no choice', () => {
		let options: FieldOptions | undefined;
		const chosen: (number | null)[] = [];
		const p = new Paged({
			fieldOptions: () => options,
			defaultSize: () => 25,
			count: () => 1200,
			format: String,
			choose: (size) => {
				chosen.push(size);
				options = size === null ? undefined : { pageSize: size };
			}
		});
		p.size = 50;
		expect(p.size).toBe(50);
		p.lasting = 100;
		expect(p.size).toBe(100);
		p.size = 25;
		expect(chosen).toEqual([50, null]);
		expect(p.size).toBe(25);
	});

	it('says which items the page shows, of how many, the last page ending at the count', () => {
		const p = paged(1200);
		expect(p.rangeText).toBe(range('1', '25', '1,200'));
		const short = paged(30);
		short.page = 1;
		expect(short.rangeText).toBe(range('26', '30', '30'));
		expect(paged(0).rangeText).toBe(range('0', '0', '0'));
	});
});
