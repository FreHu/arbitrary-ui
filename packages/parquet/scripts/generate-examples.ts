/**
 * Writes Parquet's examples to packages/parquet/src/examples/. Deterministic: re-running produces
 * identical files. `npm run examples` runs it after the app's own.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parquetWriteBuffer } from 'hyparquet-writer';
import {
	cents,
	DAY,
	MINUTE,
	random,
	round
} from '../../../scripts/lib/random-data.ts';

const OUT = join(import.meta.dirname, '..', 'src', 'examples');

const STATIONS = [
	'Main Station',
	'Old Town Square',
	'University',
	'Riverside',
	'Exhibition Grounds',
	'Castle Gate',
	'Tech Park',
	'Harbor'
];

/**
 * Builds a bike-share's trip export, the kind of table a data team keeps in Parquet: thousands of
 * rows, ids that come as INT64, instants with a time zone, distances and fares, and a column of
 * tags that is a list per row.
 */
function bikeTrips() {
	const r = random(71);
	const start = Date.UTC(2026, 4, 1);
	const trips = Array.from({ length: 5000 }, (_, i) => {
		const from = r.pick(STATIONS);
		const to = r.chance(0.2) ? from : r.pick(STATIONS);
		const minutes = Math.max(2, Math.round(4 + r.small() * 70));
		const member = r.chance(0.65);
		const electric = r.chance(0.35);
		const started = r.time(
			start + Math.floor((i * 31 * DAY) / 5000),
			(DAY / 5000) * 31,
			1000
		);
		return {
			trip: BigInt(880_000_000 + i),
			started: new Date(started),
			ended: new Date(started + minutes * MINUTE + r.int(0, 59) * 1000),
			from,
			to,
			km: round(from === to ? r.between(0.5, 4) : r.between(1, 9), 2),
			bike: electric ? 'electric' : 'classic',
			member,
			fare: cents((member ? 0 : 1.2) + minutes * (electric ? 0.25 : 0.12)),
			tags: [
				...(minutes > 45 ? ['long ride'] : []),
				...(from === to ? ['round trip'] : []),
				...(r.chance(0.03) ? ['reported damage'] : [])
			]
		};
	});
	const column = <K extends keyof (typeof trips)[number]>(name: K) =>
		trips.map((t) => t[name]);
	return parquetWriteBuffer({
		codec: 'SNAPPY',
		columnData: [
			{ name: 'trip', data: column('trip'), type: 'INT64' },
			{ name: 'started', data: column('started'), type: 'TIMESTAMP' },
			{ name: 'ended', data: column('ended'), type: 'TIMESTAMP' },
			{ name: 'from_station', data: column('from'), type: 'STRING' },
			{ name: 'to_station', data: column('to'), type: 'STRING' },
			{ name: 'distance_km', data: column('km'), type: 'DOUBLE' },
			{ name: 'bike_type', data: column('bike'), type: 'STRING' },
			{ name: 'member', data: column('member'), type: 'BOOLEAN' },
			{ name: 'fare_eur', data: column('fare'), type: 'DOUBLE' },
			{ name: 'tags', data: column('tags') }
		]
	});
}

const path = join(OUT, 'tables', 'bike-trips.parquet');
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, new Uint8Array(bikeTrips()));
console.log('wrote parquet: tables/bike-trips');
