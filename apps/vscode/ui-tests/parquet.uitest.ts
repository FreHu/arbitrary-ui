// A file read from its bytes in the preview, on Parquet: it shows as its document, with no text
// behind it; a big one opens as its first rows until Read all; a text file after it shows its own data.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { parquetWriteBuffer } from 'hyparquet-writer';
import {
	clickOpenPreview,
	openFile,
	openWithArbitraryUi,
	preview,
	previewShows,
	session
} from './harness.ts';

/** Holds the bike trips example: 5,000 rows, opened whole. */
const trips = new Uint8Array(
	readFileSync(
		join(
			import.meta.dirname,
			'../../../packages/parquet/src/examples/tables/bike-trips.parquet'
		)
	)
);

/** Holds a file one row past what opens whole (WHOLE_UP_TO): it opens as its first rows. */
const big = new Uint8Array(
	parquetWriteBuffer({
		columnData: [
			{
				name: 'n',
				data: Array.from({ length: 100_001 }, (_, i) => i),
				type: 'INT32'
			}
		]
	})
);

/** Holds the trips with their first column's data overwritten: the file is damaged. */
const damaged = trips.slice();
damaged.fill(0xff, 4, 400);

describe('Parquet files', () => {
	const vs = session('parquet', {
		files: {
			'trips.parquet': trips,
			'big.parquet': big,
			// The column's data overwritten: the footer reads, the rows don't.
			'damaged.parquet': damaged,
			'cities.json': '[{ "city": "Brno", "people": 400000 }]'
		}
	});

	test('a Parquet file shows its columns and rows; a JSON file after it shows its own', () =>
		vs.run('parquet-then-json', async ({ page, step }) => {
			await step('open trips.parquet with Arbitrary UI');
			await openWithArbitraryUi(page, 'trips.parquet');
			const view = preview(page);
			await previewShows(view, 'from_station');
			await previewShows(view, 'Main Station');

			await step('open cities.json and its preview: its data, not the trips');
			await openFile(page, 'cities.json');
			await clickOpenPreview(page);
			await previewShows(preview(page), 'Brno');
		}));

	test('a big Parquet file opens as its first rows; Read all shows every row', () =>
		vs.run('parquet-read-all', async ({ page, step }) => {
			await step('open big.parquet with Arbitrary UI');
			await openWithArbitraryUi(page, 'big.parquet');
			const view = preview(page);
			await previewShows(view, 'Showing the first 5,000 of 100,001 items.');

			await step('Read all: every row, and the strip goes');
			await view.getByRole('button', { name: 'Read all' }).click();
			await previewShows(view, 'of 100,001');
			await view
				.getByText('Showing the first 5,000 of 100,001 items.')
				.waitFor({ state: 'detached' });
		}));

	test('a damaged Parquet file says so in plain words, with Details for the reader’s own message', () =>
		vs.run('parquet-damaged', async ({ page, step }) => {
			await step('open damaged.parquet with Arbitrary UI');
			await openWithArbitraryUi(page, 'damaged.parquet');

			await step('a warning says it looks damaged, and offers Details');
			const toast = page.locator('.notification-toast', {
				hasText: 'Arbitrary UI: skipped damaged.parquet: it looks damaged'
			});
			await toast.waitFor({ timeout: 20_000 });
			await toast.getByRole('button', { name: 'Details' }).waitFor();
		}));
});
