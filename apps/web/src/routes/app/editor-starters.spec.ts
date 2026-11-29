import { describe, expect, it } from 'vitest';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import { auiStarters, cssStarters } from './editor-starters.ts';

const shown = (starters: { shown: string }[]) => starters.map((s) => s.shown);

describe('the first options over an empty tab', () => {
	it("name a config's own fields: no table, so none of its options", () => {
		const config = structureOf({
			service: 'order-sync',
			timeoutSeconds: 120,
			database: { host: 'db', port: 6432 }
		});
		expect(shown(auiStarters(config))).toEqual([
			'"service": { "hidden": true }',
			'"service": { "description": "…" }'
		]);
		expect(shown(cssStarters(config))).toEqual([
			'[data-key="service"] .au-value { font-weight: 600; }',
			'.au-label { color: var(--color-ink); }'
		]);
	});

	it('name a bare list’s columns by its path, $, total its amounts but not its ids, and hide a column', () => {
		const rows = structureOf([
			{ id: 1, orderId: 7, name: 'a', price: 3 },
			{ id: 2, orderId: 8, name: 'b', price: 4 }
		]);
		expect(shown(auiStarters(rows))).toEqual([
			'"$": { "columns": ["id", "orderId", "name", "..."] }',
			'"price": { "aggregate": "sum" }',
			'"name": { "hidden": true }'
		]);
		expect(shown(cssStarters(rows))).toEqual([
			'.au-td[data-key="id"] { font-weight: 600; }'
		]);
	});

	it('put the option into the tab as a whole aui file', () => {
		const [first] = auiStarters(structureOf({ a: 'x' }));
		expect(JSON.parse(first.text)).toEqual({ a: { hidden: true } });
	});

	it('offer nothing without data', () => {
		expect(auiStarters(undefined)).toEqual([]);
		expect(cssStarters(undefined)).toEqual([]);
	});
});
