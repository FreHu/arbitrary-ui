import { expect, it, vi } from 'vitest';
import { summarize } from './capture';

// Mocks a reading whose failure isn't an Error: a library's `throw 'text'`.
vi.mock('@arbitrary-ui/core/infer/wire', async (original) => ({
	...(await original<typeof import('@arbitrary-ui/core/infer/wire')>()),
	parseResponse: () => {
		throw 'the text stops at line 3';
	}
}));

it('notes what a reading that threw something other than an Error said', () => {
	const c = {
		id: 1,
		method: 'GET',
		url: 'https://shop.example/api/orders',
		status: 200,
		text: '{',
		at: 0,
		count: 1
	};
	expect(summarize(c).note).toContain('the text stops at line 3');
});
