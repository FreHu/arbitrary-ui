import { describe, expect, it } from 'vitest';
import { show, table } from './table-testing';

/** Reads the links in a column's cells, by heading. */
function links(column: string): (HTMLAnchorElement | null)[] {
	const ths = [...table().querySelectorAll('thead th')];
	const i = ths.findIndex((t) => t.textContent?.trim().startsWith(column));
	if (i < 0) throw new Error(`no heading "${column}"`);
	return [...table().querySelectorAll('tbody tr')].map((tr) =>
		tr.children[i].querySelector('a')
	);
}

describe('values that link somewhere', () => {
	it('coordinates open a map, and still read as numbers', async () => {
		await show([
			{
				city: 'Prague',
				lat: 50.0755,
				lng: 14.4378
			},
			{
				city: 'Brno',
				lat: 49.1951,
				lng: 16.6068
			}
		]);
		const [prague] = links('Lat');
		expect(prague?.textContent?.trim()).toBe('50.0755');
		expect(prague?.href).toContain('openstreetmap.org/?mlat=50.0755');
		expect(prague?.target).toBe('_blank');
		expect(links('City').every((a) => a === null)).toBe(true);
	});
	it('a link template links a value, which still reads as it did', async () => {
		await show(
			[
				{ appId: 730, title: 'Dota 2' },
				{ appId: 570, title: 'Dota 2 Workshop Tools' }
			],
			{ appId: { linkTemplate: 'https://store.example.com/app/{value}' } }
		);
		const [dota] = links('App ID');
		expect(dota?.textContent?.trim()).toBe('730');
		expect(dota?.href).toBe('https://store.example.com/app/730');
		expect(dota?.target).toBe('_blank');
	});
});
