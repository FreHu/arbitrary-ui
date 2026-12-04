import { describe, expect, it } from 'vitest';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { normalizeRefs } from '@arbitrary-ui/core/infer/schema/refs';
import { cellRef, cellTail } from './cells';

describe('cellRef', () => {
	it("names a .NET reference to a list by its count, in the reader's number format", () => {
		const tags = Array.from({ length: 1200 }, (_, i) => `t${i}`);
		const { value, ids } = normalizeRefs({
			tags: { $id: '1', $values: tags }
		});
		const ref = cellRef({ $ref: '1' }, columnKey('owner'), value, ids, 'de-DE');
		expect(ref?.name).toBe('1.200 items');
	});
});

describe('cellTail', () => {
	const code = { kind: 'plain', text: 'ACME-NORTH-WAREHOUSE-RETURNS' };
	const guid = { kind: 'plain', text: '3f2a8c4e-91b7-4d2e-a6f0-5c1d9e41ab07' };
	const note = {
		kind: 'text',
		text: 'Picked up at the depot after two attempts.'
	};

	it('keeps an ID’s end and a path’s file name by itself, a sentence’s start', () => {
		expect(cellTail(guid, undefined, true, false)).toBe(6);
		expect(cellTail(code, undefined, true, false)).toBeUndefined();
		expect(cellTail(note, undefined, true, false)).toBeUndefined();
	});

	it('cuts any longer value in the middle for `middle`, at its end for `end`, never for `none`', () => {
		expect(cellTail(code, 'middle', true, false)).toBe(6);
		expect(cellTail(note, 'end', true, false)).toBe(0);
		expect(cellTail(guid, 'none', true, false)).toBeUndefined();
	});

	it('keeps an address’s end, but not a link’s', () => {
		const url = {
			kind: 'link',
			href: 'https://a.example/Orders(10248)',
			text: 'a.example/Orders(10248)'
		};
		expect(cellTail(url, undefined, true, false)).toBeGreaterThan(0);
		expect(cellTail({ ...guid, href: '#x' }, undefined, true, false)).toBe(
			undefined
		);
	});

	it('cuts nothing in a cell that is not clamped or is open, or a value that is not text', () => {
		expect(cellTail(guid, undefined, false, false)).toBeUndefined();
		expect(cellTail(guid, undefined, true, true)).toBeUndefined();
		expect(
			cellTail({ kind: 'number', text: '12345678901234' }, 'end', true, false)
		).toBeUndefined();
	});
});
