import { describe, expect, it } from 'vitest';
import { swapOrder } from '../lib/swap-order';

describe('swapOrder', () => {
	it('moves the hashed chunks and assets in before the entry that imports them', () => {
		expect(
			swapOrder([
				'arbitrary-ui.js',
				'LICENSE.md',
				'chunks/a-1x2y.js',
				'assets/inter-latin.woff2',
				'chunks\\nested\\b-3z.js'
			])
		).toEqual([
			'chunks\\nested\\b-3z.js',
			'assets/inter-latin.woff2',
			'chunks/a-1x2y.js',
			'arbitrary-ui.js',
			'LICENSE.md'
		]);
	});
});
