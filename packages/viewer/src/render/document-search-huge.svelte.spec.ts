// Measures the time to the first hits on the 100k-row example (20 MB), as the web app searches it: the worker
// handed the text, parsing it on the first search. Prints the times; CPU at full speed (CDP's
// throttling slows the page and not its workers). Skipped without `npm run examples`.
import { expect, it } from 'vitest';
import hugeUrl from '@arbitrary-ui/examples/01-tables/07-huge-table.json?url';
import { ValueSearch } from './value-search.svelte';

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
			.poll(() => search.hits.length, { interval: 1, timeout: 20_000 })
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
		'nov (another word)': await time({ text: 'nov' })
	};
	for (const [name, r] of Object.entries(runs))
		console.log(
			`${name.padEnd(44)} first hits ${r.first.toFixed(0).padStart(5)} ms, all ${r.all.toFixed(0).padStart(5)} ms, ${r.total} values`
		);
	search.destroy();
	expect(runs['novak again'].first).toBeLessThan(1000);
}, 60_000);
