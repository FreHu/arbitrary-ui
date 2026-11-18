import { describe, expect, it } from 'vitest';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { normalizeRefs } from '@arbitrary-ui/core/infer/refs';
import { cellRef } from './cells';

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
