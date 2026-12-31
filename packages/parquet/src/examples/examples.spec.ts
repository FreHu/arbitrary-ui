import { readFile } from '@arbitrary-ui/core/input/decode';
import { install } from '@arbitrary-ui/core/plugins';
import { describe, expect, it } from 'vitest';
import { parquetCore } from '../core';
import { parquetExamples } from './index';
import trips from './tables/bike-trips.parquet?inline';
import { loadEmbed } from '@arbitrary-ui/viewer/render/markdown/markdown-embed';

/** Holds the writers' files the page shows copies of. */
const writers = import.meta.glob<string>('../infer/writers/*.parquet', {
	query: '?inline',
	import: 'default',
	eager: true
});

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

/** Holds the files the page ships beside it, as data addresses a Node spec can fetch. */
const shipped = import.meta.glob<string>(
	'./tables/awkward-parquet-types/*.parquet',
	{
		query: '?inline',
		import: 'default',
		eager: true
	}
);

/** Holds the page's aui files, as their text. */
const shippedText = import.meta.glob<string>(
	'./tables/awkward-parquet-types/*.json',
	{
		query: '?raw',
		import: 'default',
		eager: true
	}
);

describe('the page of awkward types', () => {
	install(parquetCore);
	const page = () =>
		parquetExamples.find((x) => x.id === 'awkward-parquet-types')!;
	/** Reads a file the page ships beside it, as the app's host does. */
	const beside = async (path: string) => {
		const text = shippedText[`./tables/${path}`];
		if (text !== undefined) return new Blob([text]);
		const url = shipped[`./tables/${path}`];
		return url ? (await fetch(url)).blob() : undefined;
	};
	const embedded = async (name: string) => {
		const read = await loadEmbed(
			beside,
			{ path: `awkward-parquet-types/${name}` },
			['blocks', 1, 'value'],
			{ language: 'en' }
		);
		if (read.kind !== 'data') throw new Error(`${name}: ${read.kind}`);
		return read;
	};

	it('is listed among the tables, beside the bike trips', () => {
		expect(page()).toMatchObject({ category: 'tables' });
	});

	it('embeds each file it names, every one read as data', async () => {
		const text = await page().load!();
		const named = [
			// Either quote: the formatter writes the title in single ones.
			...text.matchAll(/\]\(awkward-parquet-types\/([^ )]+) ["']embed["']\)/g)
		].map((m) => m[1]);
		expect(named).toHaveLength(6);
		for (const name of named) await embedded(name);
	});

	it('keeps a 38-digit decimal whole, and the aui file beside it applies', async () => {
		const read = await embedded('awkward-types.parquet');
		const rows = (read.value as Record<string, Record<string, unknown>[]>)[
			'awkward-types'
		];
		expect(rows[0].dec38).toBeTypeOf('number');
		expect(
			Object.entries(read.options).some(
				([k, o]) => k.endsWith('dec38') && o.label === 'Decimal(38, 10)'
			)
		).toBe(true);
	});

	it('holds the screenshots as pictures with their views by name, and a clip per spoken line', async () => {
		const shots = (
			(await embedded('screenshots.parquet')).value as Record<string, unknown[]>
		).screenshots as { image: { path: string }; view: unknown }[];
		expect(shots).toHaveLength(10);
		expect(shots[0].image.path).toBe('compared-light.webp');
		const speech = (
			(await embedded('speech.parquet')).value as Record<string, unknown[]>
		).speech as { sentence: string }[];
		expect(speech.map((s) => s.sentence)).toEqual([
			'Rows of numbers wake at dawn,',
			'every column finds its name.',
			'Dates remember where they went,',
			'totals never stay the same.',
			'Open files and let them sing,',
			'nothing leaves the page tonight.',
			'Every value, everything,',
			'drawn in waves of sound and light.'
		]);
	});

	it('shows the writers’ files as they are, so a run of write.py shows on the page', async () => {
		const bytesOf = async (url: string) =>
			new Uint8Array(await (await fetch(url)).arrayBuffer());
		for (const [ours, theirs] of [
			['awkward-types.parquet', writers['../infer/writers/duckdb.parquet']],
			['interval.parquet', writers['../infer/writers/duckdb-interval.parquet']],
			['variant.parquet', writers['../infer/writers/duckdb-variant.parquet']]
		] as const)
			expect(
				new Uint8Array(
					await (await beside(`awkward-parquet-types/${ours}`))!.arrayBuffer()
				)
			).toEqual(await bytesOf(theirs));
	});
});
