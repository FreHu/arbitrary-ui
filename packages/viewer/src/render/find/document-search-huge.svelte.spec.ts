// Measures the time to the first hits on the 100k-row example (20 MB), as the web app searches it: the worker
// handed the text, parsing it on the first search, and what a find's step past the listed matches waits
// for. Prints the times; CPU at full speed (CDP's
// throttling slows the page and not its workers). Skipped without `npm run examples`.
import { expect, it } from 'vitest';
import { expectWithin } from '@arbitrary-ui/core/timing-testing';
import hugeUrl from '@arbitrary-ui/examples/fixtures/huge-table.json?url';
import { KEEP, ValueSearch } from './value-search.svelte';

it('shows the first hits of a search over 1.1 million items within a second', async (ctx) => {
	const res = await fetch(hugeUrl);
	if (!res.ok) ctx.skip();
	const text = await res.text();
	const search = new ValueSearch();
	search.setDocument(JSON.parse(text), { text });

	const time = async (query: { text: string; regex?: boolean }) => {
		const t = performance.now();
		search.search(query);
		await expect
			.poll(() => search.found.hits.length, { interval: 1, timeout: 20_000 })
			.toBeGreaterThan(0);
		const first = performance.now() - t;
		await expect
			.poll(() => search.searching, { interval: 1, timeout: 20_000 })
			.toBe(false);
		return {
			first,
			all: performance.now() - t,
			total: search.total
		};
	};
	const runs = {
		'novak, first search (parse, collect, fold)': await time({ text: 'novak' }),
		'novak again': await time({ text: 'novak' }),
		'/ORD-\\d{4}/': await time({ text: 'ORD-\\d{4}', regex: true }),
		'nov (another word)': await time({ text: 'nov' }),
		'a (most values)': await time({ text: 'a' })
	};
	for (const [name, r] of Object.entries(runs))
		console.log(
			`${name.padEnd(44)} first hits ${r.first.toFixed(0).padStart(5)} ms, all ${r.all.toFixed(0).padStart(5)} ms, ${r.total} values`
		);
	// What a find's step past the listed matches waits for: the next ones, or the last ones going back.
	const more = async (name: string, from: number) => {
		const t = performance.now();
		const got = await search.more(from);
		console.log(
			`${name.padEnd(44)} ${(performance.now() - t).toFixed(0).padStart(5)} ms, ${got?.hits.length} hits`
		);
		return got;
	};
	expect((await more('a: the matches past those listed', KEEP))?.from).toBe(
		KEEP
	);
	expect(
		(await more('a: the last matches', search.total - KEEP))?.hits
	).toHaveLength(KEEP);
	// As the preview has it: each value's shown text worked out on the page, once.
	search.setShownBy({
		format: { locale: 'en-US', timeZone: 'UTC' },
		optionsAt: () => undefined
	});
	const first = await time({ text: 'novak' });
	const again = await time({ text: 'novak' });
	const date = await time({ text: 'jan 15,' });
	for (const [name, r] of Object.entries({
		'novak, as shown too, first search': first,
		'novak, as shown too, again': again,
		'"jan 15," a date as shown': date
	}))
		console.log(
			`${name.padEnd(44)} first hits ${r.first.toFixed(0).padStart(5)} ms, all ${r.all.toFixed(0).padStart(5)} ms, ${r.total} values`
		);
	expect(first.total).toBe(runs['novak again'].total);
	expect(date.total).toBeGreaterThan(0);
	search.destroy();
	expectWithin(runs['novak again'].first, 1000);
	expectWithin(first.first, 1000);
}, 60_000);
