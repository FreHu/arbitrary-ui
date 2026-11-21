import { describe, expect, it } from 'vitest';
import { unlistedNotice } from './folders.svelte';

describe('the notice of subfolders that could not be listed', () => {
	it('names each of a few', () => {
		expect(unlistedNotice(['My Music', 'My Videos'])).toBe(
			"Couldn't list My Music, My Videos: left out"
		);
	});

	it('names the first three of many and counts the rest', () => {
		const gone = Array.from({ length: 205 }, (_, i) => `node_modules/p${i}`);
		expect(unlistedNotice(gone)).toBe(
			"Couldn't list node_modules/p0, node_modules/p1, node_modules/p2 and 202 more folders: left out"
		);
		expect(unlistedNotice(gone.slice(0, 4))).toBe(
			"Couldn't list node_modules/p0, node_modules/p1, node_modules/p2 and 1 more folder: left out"
		);
	});
});
