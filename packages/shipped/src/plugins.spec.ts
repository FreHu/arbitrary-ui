import { describe, expect, it } from 'vitest';
import { shippedCore } from './core';
import { shipped } from './plugins';

describe('the shipped plugins', () => {
	it('are listed alike for hosts with a viewer and without', () => {
		expect(shippedCore.map((p) => p.name)).toEqual(shipped.map((p) => p.name));
		for (const [i, p] of shippedCore.entries())
			expect(p.files, p.name).toBe(shipped[i].files);
	});
});
