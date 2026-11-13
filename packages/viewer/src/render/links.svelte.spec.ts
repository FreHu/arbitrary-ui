import { describe, expect, it } from 'vitest';
import { show, table } from './table-testing';

/** The links in a column's cells, by heading. */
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
});
