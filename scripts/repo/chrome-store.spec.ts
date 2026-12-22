import { describe, expect, it } from 'vitest';
import { waitsForReview } from '../lib/chrome-store.ts';

/** Builds the answer the store gave while an earlier version was in review, with `change` over its error. */
const answer = (change: object = {}) =>
	JSON.stringify({
		error: {
			code: 400,
			message: 'You may not edit or publish an item that is in review.',
			status: 'FAILED_PRECONDITION',
			details: [
				{
					'@type': 'type.googleapis.com/google.rpc.ErrorInfo',
					reason: 'NOT_UPDATEABLE',
					domain: 'chromewebstore.googleapis.com'
				}
			],
			...change
		}
	});

describe('waitsForReview', () => {
	it('knows the store’s answer while an earlier version is in review', () => {
		expect(waitsForReview(answer())).toBe(true);
	});

	it('takes any other refusal as a failure', () => {
		expect(
			waitsForReview(answer({ message: 'The item was taken down.' }))
		).toBe(false);
		expect(waitsForReview(answer({ details: [] }))).toBe(false);
		expect(waitsForReview(answer({ status: 'PERMISSION_DENIED' }))).toBe(false);
		expect(waitsForReview('<html>502 Bad Gateway, in review</html>')).toBe(
			false
		);
		expect(waitsForReview('null')).toBe(false);
	});
});
