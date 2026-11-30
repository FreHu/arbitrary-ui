import { describe, expect, it } from 'vitest';
import { TakenRequests } from './devtools-log';

const at = (
	startedDateTime: string,
	method = 'GET',
	url = 'https://a.test/x'
) => ({
	startedDateTime,
	request: { method, url }
});

describe('the requests taken from the network log', () => {
	it('takes a request once, however often the log hands it over', () => {
		const taken = new TakenRequests();
		expect(taken.take(at('2026-10-27T10:00:00Z'))).toBe(true);
		expect(taken.take(at('2026-10-27T10:00:00Z'))).toBe(false);
	});

	it('takes a repeat of the same method and URL that started later', () => {
		const taken = new TakenRequests();
		taken.take(at('2026-10-27T10:00:00Z'));
		expect(taken.take(at('2026-10-27T10:00:05Z'))).toBe(true);
	});

	it('tells requests apart by method and by URL', () => {
		const taken = new TakenRequests();
		taken.take(at('2026-10-27T10:00:00Z'));
		expect(taken.take(at('2026-10-27T10:00:00Z', 'POST'))).toBe(true);
		expect(
			taken.take(at('2026-10-27T10:00:00Z', 'GET', 'https://a.test/y'))
		).toBe(true);
	});

	it('takes a request again once cleared', () => {
		const taken = new TakenRequests();
		taken.take(at('2026-10-27T10:00:00Z'));
		taken.clear();
		expect(taken.take(at('2026-10-27T10:00:00Z'))).toBe(true);
	});
});
