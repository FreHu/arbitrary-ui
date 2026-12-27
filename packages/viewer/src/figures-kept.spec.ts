// Holds the totals of columns that count every cell to what the released 0.20.0 wrote (figures-kept.json, from its
// command line). A figure that changes on purpose is named in the changelog, and here: `changed` says which line,
// `now` what it reads.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { reportOf } from './report';
import kept from './figures-kept.json';

interface Kept {
	what: string;
	name: string;
	values: unknown[];
	options?: object;
	/** Holds the fields beside the column in every item. */
	beside?: object;
	figures: Record<string, string>;
	changed?: string;
	now?: Record<string, string>;
}

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };

describe('totals read as in 0.20.0', () => {
	it.each(kept as Kept[])('$what', (k) => {
		const items = k.values.map((v, i) => ({
			id: `r${i}`,
			[k.name]: v,
			...k.beside
		}));
		for (const [aggregate, text] of Object.entries(k.figures)) {
			const { auiOptions } = parseAui(
				JSON.stringify({ [k.name]: { ...k.options, aggregate } })
			);
			const [total] = reportOf(items, auiOptions, FORMAT)[0].totals;
			expect(total.text, aggregate).toBe(k.now?.[aggregate] ?? text);
			expect(total.leftOut).toBeUndefined();
		}
	});
});
