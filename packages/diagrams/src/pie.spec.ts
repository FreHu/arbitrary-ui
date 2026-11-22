import { describe, expect, it } from 'vitest';
import { parsePie } from './pie';

describe('pie charts', () => {
	it('read the title, on the first line or its own, and each slice as written', () => {
		expect(
			parsePie(
				'pie showData\n  title Orders by channel\n  "Web" : 612\n  "Phone" : 140.5\n  %% a comment\n  "Marketplace" : 248'
			)
		).toEqual({
			title: 'Orders by channel',
			slices: [
				{
					label: 'Web',
					value: 612,
					written: '612'
				},
				{
					label: 'Phone',
					value: 140.5,
					written: '140.5'
				},
				{
					label: 'Marketplace',
					value: 248,
					written: '248'
				}
			]
		});
		expect(parsePie('pie title Pets\n  "Dogs" : 386')?.title).toBe('Pets');
		expect(parsePie('pie\n  "Dogs" : 386')?.title).toBe('');
	});

	it('leave a pie it can’t read whole unread', () => {
		expect(parsePie('pie\n  Dogs : 386')).toBeUndefined();
		expect(parsePie('pie\n  "Dogs" : -3')).toBeUndefined();
		expect(parsePie('pie title Empty')).toBeUndefined();
		expect(parsePie('pies\n  "Dogs" : 1')).toBeUndefined();
	});

	it('resolve character codes and markdown marks in a title and a label', () => {
		const pie = parsePie(
			'pie title A#59; B\n  "`**Dogs**`" : 3\n  "Cats#quot;" : 2'
		);
		expect(pie?.title).toBe('A; B');
		expect(pie?.slices.map((s) => s.label)).toEqual(['Dogs', 'Cats"']);
	});
});
