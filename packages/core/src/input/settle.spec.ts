import { describe, expect, it } from 'vitest';
import { settleAll } from './settle';

describe('settleAll', () => {
	it('keeps what was read, in order, and lists what failed with why', async () => {
		const result = await settleAll(
			['a', 'gone', 'c'],
			(name) => name,
			async (name) => {
				if (name === 'gone') throw new Error('NotFoundError');
				return name.toUpperCase();
			}
		);
		expect(result).toEqual({
			read: ['A', 'C'],
			unreadable: [{ name: 'gone', error: 'NotFoundError' }]
		});
	});
});
