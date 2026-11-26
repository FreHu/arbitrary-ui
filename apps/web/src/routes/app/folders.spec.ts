import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { unlistedNotice } from './folders.svelte';

describe('the notice of subfolders that could not be listed', () => {
	it('names each of a few', () => {
		expect(unlistedNotice(['My Music', 'My Videos'], 'en')).toBe(
			t('folders.unlisted', { count: 0, names: 'My Music, My Videos', n: '0' })
		);
	});

	it('names the first three of many and counts the rest', () => {
		const gone = Array.from({ length: 205 }, (_, i) => `node_modules/p${i}`);
		expect(unlistedNotice(gone, 'en')).toBe(
			t('folders.unlisted', {
				count: 202,
				names: 'node_modules/p0, node_modules/p1, node_modules/p2',
				n: '202'
			})
		);
		expect(unlistedNotice(gone.slice(0, 4), 'en')).toBe(
			t('folders.unlisted', {
				count: 1,
				names: 'node_modules/p0, node_modules/p1, node_modules/p2',
				n: '1'
			})
		);
	});

	it('counts the rest in the number format the reader picked', () => {
		const gone = Array.from({ length: 1205 }, (_, i) => `p${i}`);
		expect(unlistedNotice(gone, 'de-DE')).toContain(
			t('folders.unlisted', { count: 1202, names: 'p0, p1, p2', n: '1.202' })
		);
	});
});
