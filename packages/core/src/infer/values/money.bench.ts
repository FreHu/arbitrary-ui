import { expect, test } from 'vitest';
import { exampleText, hasExample } from '../../examples-testing';
import { parseJson } from '../json';
import { currencyIn } from './money';

// Finding each row's currency for one amount column, as splitting a column by currency does for a
// grouped table's charts and totals: once per row, on the 100k-row example (`npm run examples`
// writes it). The rows name their currency in a `currency` field; the second case pairs it by name
// (`priceCurrency` beside `price`), as schema.org writes an Offer.
const HUGE = 'tables/huge-table.json';

test.skipIf(!hasExample(HUGE))(
	'the currency of every row',
	{ timeout: 600_000 },
	async ({ bench }) => {
		const rows = parseJson(await exampleText(HUGE)) as Record<
			string,
			unknown
		>[];
		const paired = rows.map(({ amount, currency, ...rest }) => ({
			...rest,
			price: amount,
			priceCurrency: currency
		}));
		expect(currencyIn('amount', rows[0])).toMatch(/^[A-Z]{3}$/);
		expect(currencyIn('price', paired[0])).toMatch(/^[A-Z]{3}$/);
		const beside = () => {
			for (const r of rows) currencyIn('amount', r);
		};
		const byName = () => {
			for (const r of paired) currencyIn('price', r);
		};
		const results = await bench.compare(
			bench('amount beside currency', beside),
			bench('price beside priceCurrency', byName)
		);
		expect(results).toBeTruthy();
		// Medians of plain timed runs, printed: what the comparison above measures, readable in the log.
		const median = (run: () => unknown) => {
			const times = Array.from({ length: 21 }, () => {
				const t0 = performance.now();
				run();
				return performance.now() - t0;
			}).sort((a, b) => a - b);
			return times[10].toFixed(1);
		};
		console.log(
			`100k rows: amount beside currency ${median(beside)} ms, price beside priceCurrency ${median(byName)} ms`
		);
	}
);
