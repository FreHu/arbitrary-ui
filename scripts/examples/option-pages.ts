// Generates the pages whose point is a file beside the data: an option, a CSS file, a statistic. Each
// says what decides what you see and shows that file, rather than a table whose reason is hidden.
import { type Example } from './example.ts';
import { orders, requestTimingsCsv } from './data.ts';
import { json, markdownPage } from './markdown-page.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Holds the shared fields' wordings by language (shared-labels.json), as the category aui files hold them. */
const SHARED_LABELS = JSON.parse(
	readFileSync(join(import.meta.dirname, 'shared-labels.json'), 'utf8')
) as Record<string, unknown>;

/** Builds the example of a page from markdownPage's result, with what sits beside it. */
const pageExample = (
	file: string,
	page: ReturnType<typeof markdownPage>,
	more: Partial<Example> = {}
): Example => ({
	file,
	raw: { ext: 'md', text: page.text },
	blocks: page.blocks,
	auiOptions: page.auiOptions,
	...more
});

/** Holds the rate to euros of each currency the orders come in. */
const RATES: Record<string, number> = { EUR: 1, CZK: 0.0398, USD: 0.9213 };

/**
 * Generates the page on totals in several currencies: the same orders summed as they are, which
 * splits by currency, and converted to euros at each row's rate, which gives one total.
 */
export function totalsAcrossCurrencies(): Example {
	const rows = orders(8).map((o) => ({
		order: o.orderNumber,
		currency: o.currency,
		amount: o.amount,
		exchangeRate: RATES[o.currency]
	}));
	const convert = {
		aggregate: 'sum',
		convert: { to: 'EUR', rate: 'exchangeRate' }
	};
	const page = markdownPage([
		`# Totals across currencies

Orders come in euros, crowns and dollars. Adding them up as plain numbers would mean nothing, so a sum keeps each currency apart:`,
		{ ...json(rows, 'as-they-are'), columns: { amount: { aggregate: 'sum' } } },
		`With \`convert\`, each amount also shows in euros, at the rate in its row's \`exchangeRate\` column, and the total adds those up into one:`,
		{ ...json(rows, 'in-euros'), columns: { amount: convert } },
		`The option that does it, as the aui file beside your data holds it:`,
		{ ...json({ amount: convert }, 'option'), auiOptions: { view: 'code' } }
	]);
	return pageExample('options-and-schemas/totals-across-currencies', page);
}

/**
 * Generates the page on request timings: a long tail, where the mean hides what most requests take,
 * drawn as a box per endpoint, and the timeouts that have no duration.
 */
export function requestTimings(): Example {
	const page = markdownPage([
		`# Request timings

A mean hides a long tail. These requests mostly take tens of milliseconds, and a few take seconds. A box per endpoint shows both: the box is the middle half, the line in it the median, the dots the slow ones.`,
		`[Request timings](request-timings/request-timings.csv "embed")`,
		`The time beside each box is its median: what most of that endpoint's requests take. Open an endpoint under the chart for its requests, one row each.

Timeouts have no duration. They show empty, not as zero, so they don't pull the times down.`
	]);
	return pageExample('charts-and-graphs/request-timings', page, {
		beside: {
			'request-timings.csv': {
				text: requestTimingsCsv(),
				auiOptions: {
					$: {
						groupBy: 'endpoint',
						chart: 'boxPlot',
						measure: 'duration_ms'
					},
					time: { label: { cs: 'Čas', sk: 'Čas', uk: 'Час' } },
					method: { label: { cs: 'Metoda', sk: 'Metóda', uk: 'Метод' } },
					endpoint: { label: { cs: 'Adresa', sk: 'Adresa', uk: 'Адреса' } },
					duration_ms: {
						label: {
							en: 'Duration',
							cs: 'Doba odezvy',
							sk: 'Doba odozvy',
							uk: 'Час відповіді'
						}
					},
					response_bytes: {
						label: {
							en: 'Response size',
							cs: 'Velikost odpovědi',
							sk: 'Veľkosť odpovede',
							uk: 'Розмір відповіді'
						}
					}
				}
			}
		}
	});
}

/** Holds the options the page on options and CSS applies, as an aui file beside the orders holds them. */
const ORDER_OPTIONS = {
	$: {
		columns: [
			'orderNumber',
			'customer',
			'status',
			'items',
			'amount',
			'createdAt'
		],
		pageSize: 15
	},
	orderNumber: {
		label: { en: 'Order', cs: 'Objednávka', sk: 'Objednávka', uk: 'Замовлення' }
	},
	items: { label: { en: 'Qty', cs: 'Ks', sk: 'Ks', uk: 'К-сть' } },
	amount: { decimals: 0 },
	createdAt: {
		label: { en: 'Placed', cs: 'Objednáno', sk: 'Objednané', uk: 'Замовлено' },
		dateFormat: 'date'
	},
	status: {
		tones: { refunded: 'warn', delivered: 'neutral', cancelled: 'neutral' }
	}
};

/** Holds the CSS of the page on options and CSS: it restyles the orders' table. */
const ORDER_CSS = `.au-th {
	text-transform: uppercase;
	letter-spacing: 0.06em;
	font-size: 11px;
}
.au-td[data-key='amount'] {
	font-weight: 600;
}
.au-row:nth-child(even) {
	background: color-mix(in oklab, currentColor 4%, transparent);
}
`;

/**
 * Generates the page on the two files beside the data that shape a table: an aui file's options and a
 * CSS file, each shown, and what each changed.
 */
export function optionsAndCss(): Example {
	const { $, ...columns } = ORDER_OPTIONS;
	const page = markdownPage([
		`# Options and CSS on one table

Two files beside the data shape this table. The aui file picks the columns, the page size, the short headings, the decimals and the status colors. The CSS file changes how it looks.`,
		{ ...json(orders(40), 'orders'), auiOptions: $, columns },
		`Because of the options, the page shows 15 rows, Qty instead of Items, Placed as the day alone, and the amounts without cents. Refunded orders are amber, and delivered and cancelled ones gray. The aui file beside the data holds them as:`,
		{ ...json(ORDER_OPTIONS, 'options'), auiOptions: { view: 'code' } },
		`Because of the CSS, the headings are uppercase, the amounts bold and every other row shaded. The CSS file beside the data:

\`\`\`css
${ORDER_CSS}\`\`\`

The CSS reaches every table on its page, so this page holds only the one.`
	]);
	return pageExample('options-and-schemas/orders-with-options-and-css', page, {
		css: ORDER_CSS
	});
}

/**
 * Generates the page on labels in the reader's language: a few orders, the wordings of their fields and
 * statuses per language as the aui file holds them, and where the language is picked.
 */
export function labelsInYourLanguage(): Example {
	const rows = orders(6).map((o) => ({
		orderNumber: o.orderNumber,
		status: o.status,
		amount: o.amount,
		currency: o.currency,
		createdAt: o.createdAt
	}));
	const statuses = new Set(rows.map((r) => r.status));
	const shared = SHARED_LABELS.status as {
		values: Record<string, Record<string, string>>;
	};
	const words = {
		orderNumber: {
			label: {
				en: 'Order',
				cs: 'Objednávka',
				sk: 'Objednávka',
				uk: 'Замовлення'
			}
		},
		status: {
			label: { en: 'Status', cs: 'Stav', sk: 'Stav', uk: 'Статус' },
			values: Object.fromEntries(
				Object.entries(shared.values).filter(([v]) => statuses.has(v))
			)
		},
		amount: { label: { en: 'Amount', cs: 'Částka', sk: 'Suma', uk: 'Сума' } },
		createdAt: {
			label: { en: 'Placed', cs: 'Objednáno', sk: 'Objednané', uk: 'Замовлено' }
		}
	};
	const page = markdownPage([
		`# Labels in your language

Headings and values can read in your language. You write each wording once per language in the aui file, and the page picks the one for the language in **Settings** (at the bottom of the rail) › **Language and formats** › **Language**.`,
		{ ...json(rows, 'orders'), columns: words },
		`Switch **Language** to čeština or slovenčina: the table's headings and its status values change, and the data doesn't. The aui file holds the wordings as:`,
		{ ...json(words, 'labels'), auiOptions: { view: 'code' } },
		`The closest language wins: \`cs-CZ\`, then \`cs\`, then English. A field without your language reads in English.

Every example here is worded this way, so switching the language translates them all.`
	]);
	return pageExample('options-and-schemas/labels-in-your-language', page);
}
