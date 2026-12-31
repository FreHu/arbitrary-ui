import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLanguage } from '../i18n/language.svelte';
import { perColumn } from './per-column';
import type { Row } from './shape';

const rowsOf = (...names: string[]): Row[] =>
	names.map((name, key) => ({ key, cells: { name } }));

describe('perColumn', () => {
	afterEach(() => useLanguage('en'));

	it('works a column out once, also when nothing comes of it', () => {
		const make = vi.fn((): string | undefined => undefined);
		const made = perColumn(make);
		const rows = rowsOf('Ann');
		made(rows, 'name');
		made(rows, 'name');
		expect(make).toHaveBeenCalledTimes(1);
	});

	it('works it out again for all the result goes by', () => {
		const make = vi.fn(
			(
				rows: readonly Row[],
				column: string,
				read: number,
				title?: string,
				locale?: string
			) => [rows.length, column, read, title, locale].join()
		);
		const made = perColumn(make);
		const rows = rowsOf('Ann', 'Bob');
		expect(made(rows, 'name', 2)).toBe('2,name,2,,');
		expect(made(rows, 'city', 2)).toBe('2,city,2,,');
		expect(made(rows, 'name', 1)).toBe('2,name,1,,');
		expect(made(rows, 'name', 2, 'de')).toBe('2,name,2,de,');
		expect(made(rows, 'name', 2, undefined, 'de')).toBe('2,name,2,,de');
		// What a filter leaves is other rows.
		expect(made(rows.slice(1), 'name', 2)).toBe('1,name,2,,');
		useLanguage('de');
		made(rows, 'name', 2);
		expect(make).toHaveBeenCalledTimes(7);
	});
});

// @ts-expect-error a function is no part of a key, which can't tell it from another
perColumn((_rows, _column, read: (v: unknown) => number) => read(1));
