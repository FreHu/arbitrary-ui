import { readFile } from '@arbitrary-ui/core/input/decode';
import { install } from '@arbitrary-ui/core/plugins';
import { describe, expect, it } from 'vitest';
import { parquetCore } from '../core';
import { parquetExamples } from './index';
import trips from './tables/bike-trips.parquet?inline';

describe('the bike trips example', () => {
	install(parquetCore);

	it('is listed among the tables', () => {
		expect(parquetExamples.find((x) => x.id === 'bike-trips')).toMatchObject({
			name: 'Bike trips',
			category: 'tables'
		});
	});

	it('opens as its columns and one table, instants as ISO text and tags as a list', async () => {
		const bytes = await (await fetch(trips)).blob();
		const doc = (await readFile(new File([bytes], 'bike-trips.parquet')))
			.value as Record<string, Record<string, unknown>[]>;
		expect(Object.keys(doc)).toEqual(['columns', 'bike-trips']);
		expect(doc['bike-trips']).toHaveLength(5000);
		const [trip] = doc['bike-trips'];
		expect(trip.trip).toBe(880_000_000);
		expect(trip.started).toMatch(/^2026-05-01T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
		expect(Array.isArray(trip.tags)).toBe(true);
	});
});
