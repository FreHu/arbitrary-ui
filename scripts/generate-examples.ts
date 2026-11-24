/**
 * Writes the built-in examples to packages/examples/src/NN-category/ as NN-name.json (+ .hints.json, .labels.json,
 * .css). Deterministic: re-running produces identical files. Run with `npm run examples`.
 *
 * The NN- prefixes order the categories and the examples in them, and are stripped from the
 * displayed names.
 * Files listed in HUGE are gitignored; a fresh clone gets them from this script.
 *
 * Then runs each package's own `scripts/generate-examples.ts`: a plugin's examples live in its package.
 */
import { execFileSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	readdirSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { runnerImport } from 'vite';
import {
	cents,
	CITIES,
	DAY,
	HOUR,
	logTimes,
	MINUTE,
	random,
	round,
	type Random
} from './lib/random-data.ts';
import {
	clfTime,
	csv,
	logbackTime,
	logfmt,
	syslogTime,
	xmlElement,
	slug,
	xmlText
} from './lib/text-formats.ts';

const OUT = join(import.meta.dirname, '..', 'packages', 'examples', 'src');

// Core's detection runs on Svelte's runes, so it loads through Vite.
const { schemaFromData } = (
	await runnerImport<
		typeof import('../packages/core/src/infer/schema-from-data.ts')
	>('./packages/core/src/infer/schema-from-data.ts', {
		configFile: false,
		logLevel: 'silent',
		plugins: [svelte({ compilerOptions: { runes: true } })]
	})
).module;
// A hint per line, as the app writes them (hints-edit.ts).
const { formatHints } = (
	await runnerImport<typeof import('../packages/core/src/infer/hints-edit.ts')>(
		'./packages/core/src/infer/hints-edit.ts',
		{
			configFile: false,
			logLevel: 'silent'
		}
	)
).module;
type Hints = Parameters<typeof formatHints>[0];

interface Example {
	file: string;
	data?: unknown;
	/** Holds raw JSON, for content a JS value can't hold (duplicate keys, exact big integers). */
	text?: string;
	hints?: unknown;
	css?: string;
	/** Holds a JSON Schema written beside the data as `name.schema.json`. */
	schema?: unknown;
	/** Holds the schema files its `$ref`s point to, written beside it by name; examples may share one. */
	schemaFiles?: Record<string, unknown>;
	/** Holds data in another format, written as is with its extension: `name.csv`, `name.log`. */
	raw?: { ext: string; text: string };
	/** Holds its own labels in every language, written beside the data as `name.labels.json`. */
	labels?: unknown;
	/** Holds a folder of files by name, loaded together as one comparison. */
	files?: Record<string, unknown>;
	/** Holds a markdown page's blocks as files of their own, written to `blocks/<page>/` (markdownPage). */
	blocks?: Record<string, BlockFile>;
}

/**
 * Words `name` for a thing (a product, a file). The tables' `labels.json` words it for a person,
 * as most of their names are; an example of things says so in its own labels.
 */
const THING_NAME = {
	name: {
		cs: 'Název',
		sk: 'Názov',
		uk: 'Назва'
	}
};

/** Lists statuses most common first, since `pick` favours the start of a list. */
const STATUSES = [
	'delivered',
	'shipped',
	'paid',
	'pending',
	'refunded',
	'cancelled'
];
function orders(count: number) {
	const r = random(7);
	const { pick } = r;
	const start = Date.UTC(2026, 0, 1);
	return Array.from({ length: count }, (_, i) => ({
		id: 100000 + i,
		orderNumber: `ORD-${2026}${String(i + 1).padStart(5, '0')}`,
		customer: r.person().name,
		city: pick(CITIES),
		status: pick(STATUSES),
		items: 1 + Math.floor(r.small() * 9),
		amount: cents(r.small() * 2500),
		currency: pick(['EUR', 'CZK', 'USD']),
		createdAt: new Date(r.time(start, 280 * DAY)).toISOString(),
		express: r.chance(0.3)
	}));
}

/**
 * Generates the same order fetched twice from an API, as a regression check compares the calls: the request
 * id and the time always differ, the warehouses and the lines come back in another order, a price
 * picks up a rounding error, the status its capitals and a note a trailing space. The hints file
 * beside them says each of those doesn't count; what's left is the delivery date that moved.
 */
function apiResponsesCompared() {
	const response = (second: boolean) => ({
		requestId: second ? 'req_b81e04d6' : 'req_7f3a9c21',
		timestamp: second ? '2026-11-10T09:14:41.097Z' : '2026-11-10T09:14:03.512Z',
		order: {
			id: 'ORD-1042',
			status: second ? 'Shipped' : 'shipped',
			customer: { name: 'Jana Nováková', email: 'jana.novakova@example.com' },
			note: second ? 'Leave at the door ' : 'Leave at the door',
			warehouses: second ? ['OSR', 'PRG', 'BRQ'] : ['PRG', 'BRQ', 'OSR'],
			lines: (() => {
				const lines = [
					{
						sku: 'TEA-GRN-100',
						name: 'Green tea',
						qty: 2,
						price: 6.4
					},
					{
						sku: 'MUG-CER-350',
						name: 'Ceramic mug',
						qty: 1,
						price: second ? 12.501 : 12.5
					},
					{
						sku: 'HON-ACA-250',
						name: 'Acacia honey',
						qty: 3,
						price: 8.9
					}
				];
				return second ? [...lines].reverse() : lines;
			})(),
			total: second ? 52.001 : 52,
			currency: 'EUR',
			shipping: {
				carrier: 'PPL',
				trackingNumber: '40512378961',
				estimatedDelivery: second ? '2026-11-14' : '2026-11-12'
			}
		}
	});
	return {
		'get-order.first-call.json': response(false),
		'get-order.second-call.json': response(true),
		'get-order.hints.json': {
			$: { compare: { tolerance: 0.01, trim: true } },
			requestId: { compare: false },
			timestamp: { compare: false },
			status: { compare: { ignoreCase: true } },
			warehouses: { compare: { unordered: true } }
		}
	};
}

/**
 * Generates a shop's orders and the invoices made from them, sharing their fields' names, worded in English,
 * Czech and Slovak by one labels.json for the folder, over the examples' shared one (customer,
 * status, amount…); orders.labels.json words the orders' status its own way. The invoices come with the date they were issued, so the two aren't compared row by row.
 */
function ordersAndInvoices() {
	const r = random(66);
	const { pick } = r;
	const start = Date.UTC(2026, 8, 1);
	const orders = Array.from({ length: 8 }, (_, i) => ({
		orderNumber: `ORD-2026${String(i + 1).padStart(5, '0')}`,
		customer: r.person().name,
		city: pick(CITIES),
		status: pick(['delivered', 'shipped', 'paid', 'cancelled']),
		amount: cents(r.small() * 900),
		placed: new Date(r.time(start, 30 * DAY)).toISOString().slice(0, 10)
	}));
	const invoices = orders
		.filter((o) => o.status !== 'cancelled')
		.map((o, i) => ({
			invoiceNumber: `INV-2026${String(i + 1).padStart(4, '0')}`,
			orderNumber: o.orderNumber,
			customer: o.customer,
			status: pick(['paid', 'due', 'overdue']),
			amount: o.amount,
			due: new Date(Date.parse(o.placed) + 14 * DAY).toISOString().slice(0, 10)
		}));
	return {
		'orders.json': orders,
		'invoices.json': { issued: '2026-10-01', invoices },
		'labels.json': {
			orderNumber: {
				en: 'Order',
				cs: 'Objednávka',
				sk: 'Objednávka'
			},
			invoiceNumber: {
				en: 'Invoice',
				cs: 'Faktura',
				sk: 'Faktúra'
			},
			placed: {
				en: 'Placed',
				cs: 'Objednáno',
				sk: 'Objednané'
			},
			due: {
				en: 'Due',
				cs: 'Splatnost',
				sk: 'Splatnosť'
			},
			issued: {
				en: 'Issued',
				cs: 'Vystaveno',
				sk: 'Vystavené'
			}
		},
		'orders.labels.json': {
			status: {
				en: 'Order status',
				cs: 'Stav objednávky',
				sk: 'Stav objednávky'
			}
		}
	};
}

/** Holds one fenced block of a generated markdown page (`json`, `csv`), with the hints for it. */
interface MarkdownBlock {
	fence: string;
	text: string;
	/** Names the block on its fence (` ```csv #sales `), which its hints reach it by: `$.blocks.sales`. */
	name?: string;
	hints?: unknown;
	/** Holds hints for a column of the block's table, by its key: `$.blocks.jobs[].duration`. */
	columns?: Record<string, unknown>;
	/** Holds hints by a path inside the block: `$.cities[].profit` is `$.blocks.numbers.cities[].profit`. */
	paths?: Record<string, unknown>;
}

/** Holds a block of a markdown page as a file of its own (`blocks/<page>/<name>.<fence>`), with its hints rooted at it. */
interface BlockFile {
	text: string;
	hints?: Record<string, unknown>;
}

/**
 * Writes a markdown page from its text and its blocks, and the hints that reach each block by the
 * name on its fence: `$.blocks.sales`, which editing the text around it can't move. Each block is
 * also a file of its own, `sales.csv` with `sales.hints.json` beside it, so a spec reads the data
 * by itself and the page with it inside.
 */
function markdownPage(parts: (string | MarkdownBlock)[]) {
	let text = '';
	const hints: Record<string, unknown> = {};
	const blocks: Record<string, BlockFile> = {};
	for (const part of parts) {
		if (typeof part === 'string') {
			text += `${part.trim()}\n\n`;
			continue;
		}
		if (!part.name)
			throw new Error('A block needs a name: its file is named by it');
		const file = `${part.name}.${part.fence}`;
		if (blocks[file]) throw new Error(`Two blocks named ${part.name}`);
		text += `\`\`\`${part.fence} #${part.name}\n${part.text.trim()}\n\`\`\`\n\n`;
		const own: Record<string, unknown> = {};
		if (part.hints) {
			hints[`$.blocks.${part.name}`] = part.hints;
			own.$ = part.hints;
		}
		for (const [key, hint] of Object.entries(part.columns ?? {})) {
			hints[`$.blocks.${part.name}[].${key}`] = hint;
			own[`$[].${key}`] = hint;
		}
		for (const [path, hint] of Object.entries(part.paths ?? {})) {
			if (!path.startsWith('$.'))
				throw new Error(`${path}: a path starts at $.`);
			hints[`$.blocks.${part.name}${path.slice(1)}`] = hint;
			own[path] = hint;
		}
		blocks[file] = {
			text: `${part.text.trim()}\n`,
			...(Object.keys(own).length && { hints: own })
		};
	}
	return { text: `${text.trimEnd()}\n`, hints, blocks };
}

const json = (value: unknown, name?: string): MarkdownBlock => ({
	fence: 'json',
	text: JSON.stringify(value, null, 2),
	...(name && { name })
});

/**
 * Generates the welcome page: a markdown file that explains the app in its text and shows it
 * on the data in its code blocks, each drawn as a file of it would be. The hints file draws
 * the chart and formats its revenue.
 */
function welcome(): Example {
	// Values whose names don't settle what they are: no unit, no zone, no scale.
	const jobs = [
		['backup', '2026-03-05 02:00:00', 5400, 0.42],
		['reindex', '2026-03-05 02:30:00', 1260, 0.87],
		['report', '2026-03-05 03:15:00', 95, 0.08],
		['cleanup', '2026-03-05 04:00:00', 30, 0.03]
	].map(([job, startedAt, duration, cpuPercent]) => ({
		job,
		startedAt,
		duration,
		cpuPercent
	}));
	const page = markdownPage([
		`# Welcome to Arbitrary UI

Arbitrary UI turns data into a page you can read: tables, formatted numbers and dates, charts. Open a file, drop one on the page or paste its text, and it lays itself out. Nothing to set up, no code to write.

This page is a file too: a markdown file, its text written as text and its data in code blocks, each drawn as the file it holds would be. Its text is in the editor. The pane pickers in the header choose what each pane shows: this page, its text or its outline.

## What it reads

- **JSON** and JSONC, **YAML**, **CSV** and TSV, XML.
- **Logs**: JSON lines, logfmt, web server access logs, syslog.
- **Markdown**: its tables become tables, and a code block in any of these formats shows as its data, as on this page.

## Your data stays with you

There is no server. Files you open are read and saved by your browser, on your own disk. Nothing is uploaded, and the page is not allowed to send anything anywhere.

## Getting started

- **Paste or type data** in the Data tab. The page follows as you type.
- **Open files** from the sidebar. Any browser shows them; in Chrome or Edge on a computer they stay listed between visits, a whole folder opens too, and Ctrl+S saves your edits back to the file.
- **Pick several files together**, or drop them on the page. They are compared side by side, differences marked.
- **Arrange it** with clicks: sort, hide or move columns, group, draw a chart. **Save to hints** keeps the layout in a file beside the data, \`name.hints.json\`, so it opens that way next time; one setting saves every change as you make it. The Hints tab shows that file, to read or write by hand.
- **Install it**: the install button in the address bar of Chrome or Edge, Add to Home Screen on Android, Share › Add to Home Screen on an iPhone. It gets its own window or icon, and works offline.

## Values read by their names

The block below is one order as an online shop might store it, every value a plain string or number. Nobody said what any of them is. The page reads it from the names: \`placedAt\` is a date, \`total\` an amount in the \`currency\` beside it, \`deliveryTime\` a duration, \`brandColor\` a colour, \`tags\` a few labels.`,
		json(
			{
				orderNumber: 'ORD-202600042',
				status: 'shipped',
				placedAt: '2026-03-05T14:30:00Z',
				total: 1249.9,
				currency: 'CZK',
				weightKg: 2.4,
				deliveryTime: 'P2DT4H',
				country: 'CZ',
				website: 'example.com',
				phone: '+420 777 123 456',
				tags: ['gift', 'express'],
				brandColor: '#0ea5e9'
			},
			'order'
		),
		`Hover a name for the field as the data writes it; the icon before it says what kind of value it holds.

## When the names don't say

Names only go so far. These are a night's jobs as a scheduler logs them. \`duration\` is 5400, but 5400 what: seconds, milliseconds? \`startedAt\` names no time zone. \`cpuPercent\` at 0.42 could be 42% or under half a percent. The page doesn't guess: it shows each as written and puts a question mark beside its column's name. Hover it for what is missing.`,
		json(jobs, 'jobs'),
		`Say it once and it stays said. The same jobs again, with three hints for what the data leaves out: the durations are seconds, the times were written in Prague, the percentages are fractions of one.`,
		{
			...json(jobs),
			name: 'jobs-hinted',
			columns: {
				duration: { sourceUnit: 's' },
				startedAt: { sourceZone: 'Europe/Prague' },
				cpuPercent: { sourceUnit: 'fraction' }
			}
		},
		`Hints like these, for what the data can't say, are the ones written by hand; the Hints tab shows this page's.

## Tables

A list of objects that share their fields is a table. Click a heading to sort, click it again to reverse. Right-click one for its menu: filter, group, totals, colour scales, pinning. The magnifier above the table searches every column.`,
		json(
			orders(6).map((o) => ({
				orderNumber: o.orderNumber,
				customer: o.customer,
				city: o.city,
				status: o.status,
				amount: o.amount,
				currency: o.currency,
				createdAt: o.createdAt
			})),
			'orders'
		),
		`In the data, \`amount\` is only a number: 1830.91, nothing more. The page looked around it, found a field named \`currency\` in the same order, and wrote each amount in that currency: €1,830.91 beside CZK 915.17. Most software stops at the number. Sorting by amount groups the orders by currency first, as euros and crowns don't compare.

## Charts

A table grouped by one of its columns draws a chart of its groups: bars, lines over time, a pie, how values spread. The **Charts** page in Getting started walks through them.

## CSV, pasted

What a spreadsheet copies is CSV, and it reads the same. A few products, as one would copy them:`,
		{
			fence: 'csv',
			text: [
				'product,units,revenue',
				'Desk lamp,42,1260.00',
				'Notebook,310,1550.00',
				'Headphones,18,1440.00',
				'Water bottle,96,1152.00'
			].join('\n'),
			name: 'products',
			columns: {
				revenue: { format: 'money', currency: 'EUR', aggregate: 'sum' }
			}
		},
		`## Try this next

- Pick an example in the sidebar: each shows what the page makes of a different shape of data.
- Open a file of your own and arrange it: what you save opens the same way next time.
- Show the text beside this page and edit it: the page follows.`
	]);
	return {
		file: '00-getting-started/00-welcome',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		hints: page.hints
	};
}

/**
 * Generates the page on charts: the same sales grouped as bars by region and as columns over
 * time, flats as a scatter, then what draws from a column's menu and what an agent reads.
 */
function chartsTutorial(): Example {
	const sold = sales(60);
	const salesCsv: MarkdownBlock = {
		fence: 'csv',
		text: csv([
			['date', 'region', 'channel', 'product', 'units', 'revenue'],
			...sold.map((s) => [
				s.date,
				s.region,
				s.channel,
				s.product,
				s.units,
				s.revenue.toFixed(2)
			])
		]),
		columns: { revenue: { format: 'money', currency: 'EUR', aggregate: 'sum' } }
	};
	const flatsCsv: MarkdownBlock = {
		fence: 'csv',
		text: csv([
			['city', 'rooms', 'area', 'price'],
			...flats()
				.slice(0, 80)
				.map((f) => [f.city, f.rooms, f.area, f.price])
		]),
		columns: {
			price: { format: 'money', currency: 'EUR', decimals: 0 },
			area: { label: 'Area (m²)' }
		}
	};
	const page = markdownPage([
		`# Charts

There is no chart editor here. A chart is a table grouped by one of its columns: pick what to group by, what to add up, how to draw it. All of it from the table's own menus and the toolbar over it, and **Save to hints** keeps it.

## A total per group

Sixty sales from a year and a half, as a spreadsheet would copy them. Grouped by region, the revenue added up and drawn as bars, each bar stacked by sales channel.`,
		{
			...salesCsv,
			name: 'by-region',
			hints: {
				groupBy: 'region',
				chart: 'bars',
				measure: 'revenue',
				split: 'channel'
			}
		},
		`To get here from the plain table: right-click the Region heading, **Group by**. The toolbar over the chart then picks what each bar adds up (**Σ Revenue**), how it is drawn (**Bar**, **Pie**, **Spread**) and what stacks it (**Stacked by channel**). **Pie** shows each region's share; **Spread** draws how the single sales in each region spread out, the typical one and the outliers. Under the chart, each region opens to its rows.

## Over time

The same sales grouped by their date. A date column groups by a stretch of time, picked to give a handful to a few dozen groups; here by quarter, the units sold drawn as columns in time order and stacked by channel.`,
		{
			...salesCsv,
			name: 'by-quarter',
			hints: {
				groupBy: 'date',
				period: 'quarter',
				chart: 'bars',
				measure: 'units',
				split: 'channel'
			}
		},
		`The toolbar switches the stretch (**By quarter**: by day, week, month, year) and draws a **Line** instead of **Column**s, where daily figures would make columns too thin to read.

## One number against another

Eighty flats for sale in four cities. Does the price follow the floor area, and does it the same way everywhere? A scatter puts every flat at its area and price, coloured by city, with how closely the two move together.`,
		{
			...flatsCsv,
			name: 'flats',
			hints: {
				scatter: {
					x: 'area',
					y: 'price',
					color: 'city'
				}
			}
		},
		`To draw one yourself: right-click the heading of the number that goes across (Area), **Scatter** in the menu's first row. The vertical axis starts as the next number column, here Price; the drop-down beside the chart's title picks another, and the one beside it a column to colour by (City).

## From a column's menu

- **Histogram**: how a number column's values spread, in bands.
- **Colour**: **Shade** behind each number, a **Bar** for its size, or **± around 0** for a change, one colour below zero and another above.
- **Total**: a sum, an average, a count or the largest, in the footer row.

## For an agent

\`arbitrary-ui report sales.csv\` prints, as JSON, the numbers the page counts: each group's total, each bar's parts, every row counted by the page's own code. An agent asked "what did the Nordics sell online?" quotes them instead of adding up what it read of the file.`
	]);
	return {
		file: '00-getting-started/02-charts',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		hints: page.hints,
		labels: {
			area: { cs: 'Plocha (m²)', sk: 'Plocha (m²)', uk: 'Площа (м²)' }
		}
	};
}

/**
 * Generates the page on what spreadsheets do to a CSV they open: the values of SPREADSHEET_TRAPS a
 * table per kind of damage, narrow enough to read, each with what Excel does to them.
 */
function whatToolsGetWrong(): Example {
	const byName = new Map(SPREADSHEET_TRAPS.map((c) => [c.name, c]));
	/** Writes the named columns as a CSV block called `name`, as many rows as the longest has values. */
	const table = (name: string, names: string[]): MarkdownBlock => {
		const columns = names.map((n) => byName.get(n)!);
		const rows = Math.max(...columns.map((c) => c.values.length));
		return {
			fence: 'csv',
			name,
			text: csv([
				names,
				...Array.from({ length: rows }, (_, r) =>
					columns.map((c) => c.values[r % c.values.length])
				)
			])
		};
	};
	/** Lists what Excel does to each named column, a line each. */
	const notes = (names: string[]) =>
		names.map((n) => `- ${byName.get(n)!.note}`).join('\n');
	const section = (heading: string, text: string, names: string[]) => [
		`## ${heading}\n\n${text}`,
		table(
			heading
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, ''),
			names
		),
		`What Excel does to them, opened and saved back:\n\n${notes(names)}`
	];
	const page = markdownPage([
		`# What tools get wrong

A CSV is text. Every value in it is written the way the program that made it meant it: a ZIP code with its leading zeroes, an order number nineteen digits long, a gene called MARCH1. Open it in a spreadsheet and the spreadsheet decides what each value is, before you see it, and often decides wrong. Save it back and the damage is in the file.

The tables below are those values, a kind of damage each, as CSV blocks in this page. This page reads them as they are written, and the notes under each table say what Excel does to them instead (Excel for Microsoft 365 with its default settings. Google Sheets and LibreOffice do most of the same.). A column here becomes numbers, dates or yes/no only when every value in it agrees.`,
		...section(
			'Identifiers that look like numbers',
			'A ZIP code, an order number, a card, a phone number: digits, but not numbers to be summed. Leading zeroes, every digit past the fifteenth and the + of a phone number are part of them.',
			['ZIP', 'Order ID', 'Card', 'Phone']
		),
		...section(
			'Codes that look like numbers',
			'A product code with an E in it and a version with a trailing zero are names, not quantities.',
			['Product code', 'Version']
		),
		...section(
			'Codes that look like dates',
			'A part number with a dash, a gene name, a size in inches: each reads as a day of the year to a spreadsheet.',
			['Part no.', 'Gene', 'Size']
		),
		...section(
			'Dates and times',
			'A date written the way the world agrees on stays as it is here, shown in your own format. One written month first is read month first only where the computer is set that way.',
			['Date', 'US date', 'Time']
		),
		...section(
			'Values rewritten in another style',
			'Nothing is lost here, but the file no longer says what it said.',
			['Discount', 'Active']
		),
		...section(
			'Text that becomes code',
			'A note that starts with = or - is a formula to a spreadsheet. Here it is the text it is, and nothing in a file ever runs.',
			['Comment']
		)
	]);
	return {
		file: '00-getting-started/03-what-tools-get-wrong',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		labels: {
			ZIP: {
				en: 'ZIP',
				cs: 'PSČ',
				sk: 'PSČ',
				uk: 'Індекс'
			},
			'Order ID': {
				cs: 'Číslo objednávky',
				sk: 'Číslo objednávky',
				uk: 'Номер замовлення'
			},
			Card: {
				cs: 'Karta',
				sk: 'Karta',
				uk: 'Картка'
			},
			Phone: {
				cs: 'Telefon',
				sk: 'Telefón',
				uk: 'Телефон'
			},
			Date: {
				cs: 'Datum',
				sk: 'Dátum',
				uk: 'Дата'
			},
			'US date': {
				cs: 'Datum v USA',
				sk: 'Dátum v USA',
				uk: 'Дата в США'
			},
			'Part no.': {
				cs: 'Číslo dílu',
				sk: 'Číslo dielu',
				uk: 'Номер деталі'
			},
			Gene: {
				cs: 'Gen',
				sk: 'Gén',
				uk: 'Ген'
			},
			'Product code': {
				cs: 'Kód výrobku',
				sk: 'Kód výrobku',
				uk: 'Код товару'
			},
			Version: {
				cs: 'Verze',
				sk: 'Verzia',
				uk: 'Версія'
			},
			Size: {
				cs: 'Rozměr',
				sk: 'Rozmer',
				uk: 'Розмір'
			},
			Time: {
				cs: 'Čas',
				sk: 'Čas',
				uk: 'Час'
			},
			Discount: {
				cs: 'Sleva',
				sk: 'Zľava',
				uk: 'Знижка'
			},
			Active: {
				cs: 'Aktivní',
				sk: 'Aktívny',
				uk: 'Активний'
			},
			Comment: {
				cs: 'Komentář',
				sk: 'Komentár',
				uk: 'Коментар'
			}
		}
	};
}

/**
 * Generates the page on shaping a table: orders with their customer and lines nested inside,
 * first as they come, then with the order number pinned, the customer's name and e-mail and
 * the lines' total pulled up as columns, and the e-mail masked; then what each export keeps.
 */
function shapingATable(): Example {
	const nested = nestedOrders(8);
	const page = markdownPage([
		`# Shaping a table

An online shop's export, eight orders. Each carries its customer, its lines and its payment as objects inside it, the way an API or a document database returns them. Most tools either show that as text or flatten it into dozens of columns. Here it is a table whose nested parts open where they are.

## As it comes

Click a customer or a list of lines to open it in place. What you'd look for first, who ordered and how much, is one click deep in every row.`,
		json(nested, 'as-it-comes'),
		`## Arranged

The same orders, arranged with a few clicks, each saved to the hints beside this file:

- **The order number is pinned**: right-click its heading, **Pin left**. It stays at the edge while the table scrolls sideways.
- **The customer's name and e-mail are columns**: right-click the Customer heading and pick them under **Pull up**. They sit beside the customer, marked as pulled up; the customer still opens whole.
- **The order's subtotal is a column**, Line Items · Σ Total: under the Line Items heading's **Pull up**, the lines' totals summed, marked as calculated. Nothing in the file holds that number.
- **The e-mail is masked**: the one step that is a hint written by hand, \`"mask": "ends"\` on \`customer.email\`. It shows only its end, and so does everything made from this page: search, copies, exports.`,
		{
			...json(nested),
			name: 'arranged',
			hints: {
				add: ['customer.name', 'customer.email', 'lineItems[].total:sum']
			},
			columns: {
				orderNumber: { pinned: 'left' },
				'customer.email': { mask: 'ends' }
			}
		},
		`## Taking it along

**Export**, at the top right, takes it out of the app in the shape you see:

- **A page** (\`.html\`): this table as it is here, pinned, pulled up and masked, still sorting and filtering, for someone without the app. It opens offline; the e-mail is masked inside it too, not just hidden.
- **A PDF**: the rows and totals shown, for paper or a message.
- **The data with the added columns**: a copy of the file where the pulled-up name, e-mail and subtotal are real fields of each order, for a spreadsheet or a database import that can't read the nesting. In the file's own format, masks included. \`arbitrary-ui add-fields\` writes the same from a terminal.
- **The files, to keep working on**: the data with its hints, zipped, for someone who will open it here and keep arranging.`
	]);
	return {
		file: '00-getting-started/01-shaping-a-table',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		hints: page.hints
	};
}

/** Orders as `mongoexport` writes them: Extended JSON for ids, dates and exact numbers. */
function mongoOrders() {
	return orders(6).map((o, i) => ({
		_id: {
			$oid: `65e6f1a2c3b4d5e6f7a8${String(o.id).padStart(6, '0')}`.slice(-24)
		},
		orderNumber: o.orderNumber,
		customer: o.customer,
		status: o.status,
		items: o.items,
		total: { $numberDecimal: o.amount.toFixed(2) },
		currency: o.currency,
		// Mongo writes dates outside 1970–9999 as milliseconds; some tools always do.
		createdAt: {
			$date:
				i === 1 ? { $numberLong: String(Date.parse(o.createdAt)) } : o.createdAt
		},
		// Past 2^53: exact only as text.
		sequence: { $numberLong: String(9007199254740993n + BigInt(i)) }
	}));
}

/** Generates the same orders as a DynamoDB Scan returns them: every value tagged with its type. */
function dynamoScan() {
	const items = orders(6).map((o) => ({
		pk: { S: `ORDER#${o.orderNumber}` },
		customer: { S: o.customer },
		status: { S: o.status },
		items: { N: String(o.items) },
		total: { N: o.amount.toFixed(2) },
		currency: { S: o.currency },
		createdAt: { S: o.createdAt },
		express: { BOOL: o.express },
		note: o.express ? { S: 'Leave at the door' } : { NULL: true },
		address: { M: { city: { S: o.city }, country: { S: 'CZ' } } }
	}));
	return {
		Items: items,
		Count: items.length,
		ScannedCount: items.length
	};
}

/** Generates the same orders from Firestore's REST API: documents with typed fields one level down. */
function firestoreDocuments() {
	const place = [
		[50.0755, 14.4378],
		[49.1951, 16.6068],
		[49.7384, 13.3736]
	];
	return {
		documents: orders(6).map((o, i) => ({
			name: `projects/shop/databases/(default)/documents/orders/${o.orderNumber}`,
			fields: {
				customer: { stringValue: o.customer },
				status: { stringValue: o.status },
				items: { integerValue: String(o.items) },
				total: { doubleValue: o.amount },
				currency: { stringValue: o.currency },
				placedAt: { timestampValue: o.createdAt },
				express: { booleanValue: o.express },
				shipTo: {
					geoPointValue: {
						latitude: place[i % 3][0],
						longitude: place[i % 3][1]
					}
				},
				tags: {
					arrayValue: o.express ? { values: [{ stringValue: 'express' }] } : {}
				}
			},
			createTime: o.createdAt,
			updateTime: o.createdAt
		}))
	};
}

/** Generates sales lines for the chart examples: uneven regions and channels, so the bars differ. */
function sales(count: number) {
	const r = random(23);
	const { weighted } = r;
	const start = Date.UTC(2025, 0, 1);
	return Array.from({ length: count }, (_, i) => {
		const [, product, price] = r.pick(PRODUCTS);
		const units = r.int(1, 6);
		return {
			id: 5000 + i,
			date: new Date(r.time(start, 540 * DAY, DAY)).toISOString().slice(0, 10),
			region: weighted([
				['Central Europe', 5],
				['Nordics', 3],
				['Iberia', 2],
				['Balkans', 1.5],
				['Baltics', 1]
			]),
			channel: weighted([
				['Online', 5],
				['Store', 3],
				['Partner', 1.5]
			]),
			product,
			units,
			revenue: cents(units * price * r.between(0.85, 1.15))
		};
	});
}
/**
 * Generates a site's daily visitors per channel over four months: weekends dip, organic grows, a paid
 * campaign spikes for two weeks. Too many periods for columns to read; lines do.
 */
function dailyTraffic() {
	const r = random(37);
	// Whole weeks from a Monday: a last week cut short would read as a collapse.
	const start = Date.UTC(2026, 1, 2);
	const days = 17 * 7;
	const channels: [string, number, number][] = [
		// Name, visitors on day one, growth per day.
		['Organic search', 900, 4],
		['Paid ads', 400, 0],
		['Social', 250, 1.5]
	];
	return Array.from({ length: days }, (_, d) => {
		const day = new Date(start + d * DAY);
		const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
		return channels.map(([channel, base, growth]) => {
			const campaign = channel === 'Paid ads' && d >= 60 && d < 74 ? 2.6 : 1;
			const visitors = Math.round(
				(base + growth * d)
					* (weekend ? 0.62 : 1)
					* campaign
					* r.between(0.9, 1.1)
			);
			return {
				date: day.toISOString().slice(0, 10),
				channel,
				visitors,
				signups: Math.round(visitors * r.between(0.018, 0.03))
			};
		});
	}).flat();
}

/**
 * Generates flats for sale: price rises with floor area, at a different rate per city, so the dots form a
 * band per colour. A few overpriced outliers stand apart.
 */
function flats() {
	const r = random(38);
	const cities: [string, number, number][] = [
		// City, price per m², weight.
		['Prague', 5200, 5],
		['Brno', 3600, 3],
		['Ostrava', 1900, 2],
		['Plzeň', 2800, 1.5]
	];
	const byWeight = cities.map((c): [typeof c, number] => [c, c[2]]);
	return Array.from({ length: 300 }, (_, i) => {
		const [city, perM2] = r.weighted(byWeight);
		const rooms = 1 + Math.floor(r.small() * 5);
		const area = Math.round(22 + rooms * 18 + r() * 20);
		const outlier = r.chance(0.02) ? 1.6 : 1;
		return {
			id: `FL-${1000 + i}`,
			city,
			rooms,
			area,
			price:
				Math.round((area * perM2 * r.between(0.85, 1.15) * outlier) / 100)
				* 100,
			floor: r.int(0, 8)
		};
	});
}

/** Generates a watchlist: each stock's last 30 closing prices, a random walk with its own drift and swing. */
function watchlist() {
	const r = random(39);
	const stocks: [string, string, number, number, number][] = [
		// Symbol, name, start price, drift per day, swing per day.
		['NRDC', 'Nordic Cables', 42, 0.006, 0.015],
		['ALPS', 'Alpine Solar', 118, -0.004, 0.025],
		['BRWN', 'Brno Wind', 23.5, 0.001, 0.01],
		['TATR', 'Tatra Logistics', 310, 0.002, 0.008],
		['DANU', 'Danube Foods', 67, -0.001, 0.012],
		['MORA', 'Morava Chips', 15.2, 0.012, 0.04],
		['VLTV', 'Vltava Bank', 88, 0, 0.006],
		['KRKN', 'Krkonoše Pharma', 154, -0.008, 0.02]
	];
	return stocks.map(([symbol, name, start, drift, swing]) => {
		const closes = r.walk(start, 30, drift, swing).map(cents);
		const last = closes.at(-1)!;
		return {
			symbol,
			name,
			price: last,
			change: round((last - closes[0]) / closes[0], 3),
			last30Days: closes
		};
	});
}

/**
 * Generates a made-up stock's trading days as an exchange's API sends them: the day, the first, highest,
 * lowest and last price, and how many shares changed hands, more on days that moved a lot.
 */
function dailyCandles() {
	const r = random(79);
	const days: number[] = [];
	for (let t = Date.UTC(2026, 5, 1); days.length < 90; t += 86_400_000) {
		const weekday = new Date(t).getUTCDay();
		if (weekday !== 0 && weekday !== 6) days.push(t);
	}
	let close = 42;
	return days.map((t) => {
		const open = cents(close * (1 + r.normal() * 0.004));
		// The day's trades as a walk from the open: its high and low are where it went.
		const path = [open, ...r.walk(open, 24, 0.00005, 0.007)];
		close = path.at(-1)!;
		const move = Math.abs(close - open) / open;
		return {
			date: new Date(t).toISOString().slice(0, 10),
			open,
			high: cents(Math.max(...path)),
			low: cents(Math.min(...path)),
			close: cents(close),
			volume: Math.round(120_000 * (1 + move * 60) * (0.7 + r.small()))
		};
	});
}

/**
 * Generates parcel deliveries: each carrier with its own typical time and how much it varies, a few parcels
 * stuck for days. A sum or an average per carrier would hide all of that.
 */
/**
 * Lists feature ideas with the average of a team's votes, 1 to 5, on how useful each is and how cool:
 * a quadrant chart's points, a few in every quarter and some close together.
 */
function featureIdeas() {
	const ideas: [string, string, number, number][] = [
		// Feature, area, useful, cool.
		['CSV export', 'Data', 4.6, 2.1],
		['Dark mode', 'Look', 3.1, 4.4],
		['Keyboard shortcuts', 'Speed', 4.2, 3.6],
		['Undo history', 'Editing', 4.7, 3.2],
		['Animated charts', 'Look', 1.8, 4.6],
		['Saved filters', 'Data', 4.1, 2.6],
		['Emoji reactions', 'Social', 1.6, 3.4],
		['Offline mode', 'Speed', 3.9, 4.1],
		['Custom themes', 'Look', 2.4, 4.2],
		['Audit log', 'Data', 3.7, 1.4],
		['Live cursors', 'Social', 2.9, 4.8],
		['Print layout', 'Data', 3.3, 1.7],
		['Sound effects', 'Look', 1.2, 2.2],
		['Spreadsheet import', 'Data', 4.4, 2.9],
		['Achievement badges', 'Social', 1.5, 2.6],
		['Command palette', 'Speed', 3.8, 4.3],
		['Weekly digest email', 'Social', 2.2, 1.6],
		['Two-factor sign-in', 'Data', 4.0, 1.9]
	];
	return ideas.map(([feature, area, useful, cool], i) => ({
		id: i + 1,
		feature,
		area,
		useful,
		cool
	}));
}

/**
 * Builds a month's cloud bill as its line items: a service, what of it was used (SKU), a region and
 * the cost. A few services cost most of it and a long tail costs little each, as a real bill runs:
 * too many groups for a pie, which a treemap shows whole.
 */
function cloudBill() {
	const r = random(31);
	const services: [string, number, string[]][] = [
		// Service, its rough monthly cost in USD, what is billed under it.
		[
			'Compute',
			18400,
			['On-demand instances', 'Reserved instances', 'Spot instances']
		],
		['Kubernetes', 9600, ['Cluster management', 'Worker nodes']],
		[
			'Database',
			8200,
			['Instance hours', 'Storage', 'Backups', 'I/O requests']
		],
		[
			'Object storage',
			5100,
			['Standard storage', 'Infrequent access', 'Requests']
		],
		['Data transfer', 4300, ['Internet egress', 'Inter-region', 'Inter-zone']],
		['Content delivery', 2900, ['Requests', 'Edge traffic']],
		['Load balancing', 2100, ['Load balancer hours', 'Processed traffic']],
		['Data warehouse', 1900, ['Queries', 'Storage']],
		['Logging', 1500, ['Ingestion', 'Retention']],
		['Cache', 1200, ['Node hours']],
		['Monitoring', 980, ['Metrics', 'Alerts', 'Dashboards']],
		['NAT gateway', 760, ['Gateway hours', 'Processed traffic']],
		['Serverless functions', 640, ['Invocations', 'Compute time']],
		['Message queues', 420, ['Requests']],
		['Search', 390, ['Instance hours', 'Storage']],
		['Container registry', 260, ['Storage', 'Transfer']],
		['Machine learning', 240, ['Training hours', 'Endpoints']],
		['Backup', 210, ['Snapshot storage']],
		['Secrets manager', 120, ['Secrets', 'API calls']],
		['Email delivery', 95, ['Messages']],
		['Key management', 70, ['Keys', 'Requests']],
		['DNS', 48, ['Hosted zones', 'Queries']],
		['VPN', 36, ['Connection hours']],
		['Certificates', 12, ['Private certificates']]
	];
	const regions: [string, number][] = [
		['eu-central', 6],
		['us-east', 3],
		['ap-southeast', 1]
	];
	const rows: Record<string, unknown>[] = [];
	for (const [service, monthly, skus] of services)
		for (const sku of skus)
			for (const [region, weight] of regions) {
				// A service runs mostly where the customers are; some SKUs aren't used in every region.
				if (region !== 'eu-central' && r.chance(0.35)) continue;
				const share = weight / 10 / skus.length;
				rows.push({
					id: `LI-${String(rows.length + 1).padStart(4, '0')}`,
					service,
					sku,
					region,
					cost: cents(monthly * share * r.between(0.6, 1.4))
				});
			}
	return rows;
}

function deliveries(count: number) {
	const r = random(40);
	const carriers: [string, number, number, number][] = [
		// Carrier, typical hours, spread (log scale), weight.
		['Swift Post', 22, 0.25, 4],
		['Parcel One', 30, 0.45, 3],
		['EuroLink', 44, 0.35, 2],
		['Budget Freight', 70, 0.6, 1.5],
		['Same Day Courier', 6, 0.3, 1]
	];
	const byWeight = carriers.map((c): [typeof c, number] => [c, c[3]]);
	const start = Date.UTC(2026, 4, 4);
	return Array.from({ length: count }, (_, i) => {
		const [carrier, typical, sd] = r.weighted(byWeight);
		const stuck = r.chance(0.02) ? r.between(4, 8) : 1;
		return {
			id: `PCL-${70000 + i}`,
			carrier,
			shippedAt: new Date(r.time(start, 60 * DAY, HOUR)).toISOString(),
			weightKg: round(0.3 + r.small() * 20, 1),
			// Log-normal: normal noise, exponentiated.
			hours: round(typical * Math.exp(r.normal() * sd) * stuck, 1)
		};
	});
}

/**
 * Generates a shop's order export with three mistakes in 1,200 rows, as exports have them: a misspelt
 * status, an order without its customer's email, an amount left null. The schema written from it
 * holds anyway and names them.
 */
function exportedOrders() {
	const r = random(62);
	const { pick } = r;
	const start = Date.UTC(2026, 0, 1);
	const rows = Array.from({ length: 1200 }, (_, i) => {
		const person = r.person();
		const placed = r.time(start, 280 * DAY, MINUTE);
		const status = pick(STATUSES);
		const sent = ['shipped', 'delivered'].includes(status);
		return {
			orderNumber: `SO-${String(40001 + i)}`,
			placedAt: new Date(placed).toISOString(),
			status,
			channel: pick(['web', 'app', 'store', 'phone']),
			customer: {
				name: person.name,
				email: person.email,
				country: pick(['CZ', 'SK', 'AT', 'DE', 'PL'])
			},
			items: 1 + Math.floor(r.small() * 6),
			amount: cents(15 + r.small() * 1200),
			currency: pick(['EUR', 'CZK']),
			...(r.chance(0.08)
				? { coupon: pick(['SPRING10', 'WELCOME', 'VIP']) }
				: {}),
			...(sent
				? {
						trackingUrl: `https://track.example.com/p/${(placed % 1e9).toString(36).toUpperCase()}`
					}
				: {}),
			...(status === 'delivered'
				? {
						deliveredOn: new Date(placed + r.int(1, 6) * DAY)
							.toISOString()
							.slice(0, 10)
					}
				: {})
		};
	});
	rows[211].status = 'shiped';
	delete (rows[534].customer as { email?: string }).email;
	(rows[987] as { amount: number | null }).amount = null;
	return rows;
}

const EXPORTED_ORDERS = exportedOrders();

/** Generates an old system's order export: terse keys and one-letter codes, readable only with its schema. */
function legacyOrders() {
	const r = random(41);
	const { pick } = r;
	const start = Date.UTC(2026, 2, 1);
	return Array.from({ length: 120 }, (_, i) => ({
		ord_no: `A${String(880001 + i).padStart(7, '0')}`,
		cust: r.person().name,
		st: pick(['P', 'P', 'P', 'S', 'S', 'D', 'C']),
		chan: pick(['W', 'W', 'W', 'S', 'T']),
		amt: cents(20 + r.small() * 900),
		ccy: pick(['EUR', 'EUR', 'EUR', 'CZK']),
		ts: new Date(r.time(start, 45 * DAY, MINUTE)).toISOString(),
		upd_by: pick(['batch', 'batch', 'jnovak', 'pkral'])
	}));
}

const LEGACY_ORDERS_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Order export',
	type: 'array',
	items: { $ref: '#/$defs/order' },
	$defs: {
		order: {
			type: 'object',
			required: ['ord_no', 'st', 'amt', 'ccy', 'ts'],
			properties: {
				ord_no: { type: 'string', title: 'Order number' },
				ts: {
					type: 'string',
					format: 'date-time',
					title: 'Placed',
					description: 'When the customer confirmed the order, in UTC'
				},
				cust: { type: 'string', title: 'Customer' },
				st: {
					title: 'Status',
					description: 'Where the order is in fulfilment',
					oneOf: [
						{ const: 'P', title: 'Paid' },
						{ const: 'S', title: 'Shipped' },
						{ const: 'D', title: 'Delivered' },
						{ const: 'C', title: 'Cancelled' }
					]
				},
				amt: {
					type: 'number',
					title: 'Amount',
					description: 'Order total including VAT, in the order currency'
				},
				ccy: {
					type: 'string',
					enum: ['EUR', 'CZK'],
					title: 'Currency'
				},
				chan: {
					type: 'string',
					enum: ['W', 'S', 'T'],
					'x-enumNames': ['Web shop', 'Store', 'Telephone'],
					title: 'Channel'
				},
				upd_by: {
					type: 'string',
					title: 'Last changed by',
					description: 'A user name, or "batch" for the nightly import'
				}
			}
		}
	}
};

/**
 * Holds an accounting system's definitions, shared by its exports' schemas as `common.schema.json`:
 * generated schemas split this way, each type once, referred to from every document that uses it.
 */
const ACCOUNTING_COMMON_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	$id: 'common.schema.json',
	title: 'Shared accounting types',
	$defs: {
		date: { type: 'string', format: 'date' },
		amount: {
			type: 'number',
			description: 'In the document currency, rounded to cents'
		},
		currency: {
			type: 'string',
			enum: ['EUR', 'CZK'],
			title: 'Currency'
		},
		documentStatus: {
			title: 'Status',
			description: 'Where the document is in its life',
			oneOf: [
				{ const: 'D', title: 'Draft' },
				{ const: 'S', title: 'Sent' },
				{ const: 'P', title: 'Paid' },
				{ const: 'O', title: 'Overdue' }
			]
		},
		party: {
			type: 'object',
			properties: {
				nm: { type: 'string', title: 'Name' },
				vat: {
					type: 'string',
					title: 'VAT ID',
					description: 'Country prefix and number, as on the VIES register'
				},
				addr: { $ref: '#/$defs/address' }
			}
		},
		address: {
			type: 'object',
			title: 'Address',
			properties: {
				cty: { type: 'string', title: 'City' },
				ctry: {
					type: 'string',
					title: 'Country',
					description: 'ISO 3166-1 alpha-2 code'
				}
			}
		}
	}
};

const COMMON = 'common.schema.json#/$defs';

/** Generates a customer as the accounting export writes one: terse keys, an address nested in it. */
function accountingParty(r: Random) {
	const p = r.person();
	const ctry = r.pick(['CZ', 'CZ', 'SK', 'AT', 'DE']);
	return {
		nm: `${p.last} ${r.pick(['s.r.o.', 'a.s.', 'GmbH', 'Trading'])}`,
		vat: `${ctry}${r.int(10000000, 99999999)}`,
		addr: { cty: r.pick(CITIES), ctry }
	};
}

/** Generates issued invoices from an accounting system, readable through a schema that shares its types. */
function invoices() {
	const r = random(58);
	const start = Date.UTC(2026, 1, 1);
	const day = (t: number) => new Date(t).toISOString().slice(0, 10);
	return Array.from({ length: 60 }, (_, i) => {
		const issued = r.time(start, 90 * DAY, DAY);
		const net = cents(80 + r.small() * 6000);
		const vat = cents(net * 0.21);
		return {
			inv_no: `FV-2026-${String(412 + i).padStart(4, '0')}`,
			iss: day(issued),
			due: day(issued + 14 * DAY),
			st: r.pick(['P', 'P', 'S', 'O', 'D']),
			buy: accountingParty(r),
			net_total: net,
			vat,
			total: cents(net + vat),
			ccy: r.pick(['EUR', 'CZK'])
		};
	});
}

const INVOICES_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Invoice export',
	type: 'array',
	items: {
		type: 'object',
		properties: {
			inv_no: { type: 'string', title: 'Invoice' },
			iss: { $ref: `${COMMON}/date`, title: 'Issued' },
			due: { $ref: `${COMMON}/date`, title: 'Due' },
			st: { $ref: `${COMMON}/documentStatus` },
			buy: { $ref: `${COMMON}/party`, title: 'Customer' },
			net_total: { $ref: `${COMMON}/amount`, title: 'Net' },
			vat: { $ref: `${COMMON}/amount`, title: 'VAT' },
			total: {
				$ref: `${COMMON}/amount`,
				title: 'Total',
				description: 'Net plus VAT'
			},
			ccy: { $ref: `${COMMON}/currency` }
		}
	}
};

/** Generates credit notes from the same system: other fields, the same shared types. */
function creditNotes() {
	const r = random(59);
	const start = Date.UTC(2026, 2, 1);
	return Array.from({ length: 18 }, (_, i) => ({
		cn_no: `DN-2026-${String(31 + i).padStart(4, '0')}`,
		inv_no: `FV-2026-${String(r.int(412, 471)).padStart(4, '0')}`,
		iss: new Date(r.time(start, 60 * DAY, DAY)).toISOString().slice(0, 10),
		st: r.pick(['P', 'S', 'D']),
		buy: accountingParty(r),
		refund: -cents(10 + r.small() * 900),
		ccy: r.pick(['EUR', 'CZK']),
		rsn: r.pick([
			'Returned goods',
			'Price corrected',
			'Damaged in transit',
			'Duplicate invoice'
		])
	}));
}

const CREDIT_NOTES_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Credit note export',
	type: 'array',
	items: {
		type: 'object',
		properties: {
			cn_no: { type: 'string', title: 'Credit note' },
			inv_no: {
				type: 'string',
				title: 'Invoice',
				description: 'The invoice it corrects'
			},
			iss: { $ref: `${COMMON}/date`, title: 'Issued' },
			st: { $ref: `${COMMON}/documentStatus` },
			buy: { $ref: `${COMMON}/party`, title: 'Customer' },
			refund: {
				$ref: `${COMMON}/amount`,
				title: 'Refund',
				description: 'Negative: what goes back to the customer'
			},
			ccy: { $ref: `${COMMON}/currency` },
			rsn: { type: 'string', title: 'Reason' }
		}
	}
};

/**
 * Generates a page of a shipping API's response. Its schema is one line pointing into the API's own
 * definitions, kept as an OpenAPI document keeps them, under `components/schemas`.
 */
function shipmentPage() {
	const r = random(60);
	const start = Date.UTC(2026, 10, 2, 6);
	const place = () => ({
		cty: r.pick(CITIES),
		zip: String(r.int(10000, 79999))
	});
	return {
		data: Array.from({ length: 25 }, (_, i) => ({
			id: `shp_${(0x5a10 + i * 37).toString(16)}`,
			trk: `CZ${r.int(100000000, 999999999)}`,
			state: r.pick(['in_transit', 'delivered', 'label_created', 'exception']),
			from: place(),
			to: place(),
			kg: round(0.2 + r.small() * 24, 1),
			eta: new Date(r.time(start, 6 * DAY, 30 * MINUTE)).toISOString()
		})),
		page: {
			n: 1,
			of: 9,
			total: 213
		}
	};
}

/**
 * Generates a marketplace's sellers, rated out of 5. Ratings run high, as they do on every marketplace,
 * so by their own spread the worst-rated shop would look terrible; the schema's 1 to 5 says otherwise.
 */
function sellerRatings() {
	const r = random(61);
	const shops = [
		'Kávovar.cz',
		'Bike Point Brno',
		'Zahrada Online',
		'Hračky Ostrava',
		'Pet Shop Praha',
		'Outdoor Sever',
		'Knihy Dobrovský',
		'Elektro Plus',
		'Bylinky a čaje',
		'Fotolab',
		'Sport Kutná Hora',
		'Domácí potřeby'
	];
	return shops.map((shop) => ({
		shop,
		rating: round(r.between(3.6, 4.95), 1),
		reviews: Math.round(20 + r.small() * 4000),
		onTime: round(r.between(78, 99.5), 1),
		dispatch: `PT${r.pick([4, 12, 18, 24, 24, 48, 72])}H`
	}));
}

const SELLER_RATINGS_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Seller ratings',
	type: 'array',
	items: {
		type: 'object',
		properties: {
			shop: { type: 'string', title: 'Shop' },
			rating: {
				type: 'number',
				title: 'Rating',
				description: 'Average of the customers’ stars, 1 to 5',
				minimum: 1,
				maximum: 5,
				multipleOf: 0.1
			},
			reviews: {
				type: 'integer',
				title: 'Reviews',
				minimum: 0
			},
			onTime: {
				type: 'number',
				title: 'Shipped on time (%)',
				minimum: 0,
				maximum: 100,
				multipleOf: 0.1
			},
			dispatch: {
				type: 'string',
				format: 'duration',
				title: 'Usual dispatch',
				description: 'From the order to the parcel leaving the shop'
			}
		}
	}
};

/**
 * Generates a shop's payments, each paid by card, bank transfer or PayPal: one `method` field whose fields
 * depend on which. One was taken in cash, which the schema doesn't allow.
 */
function paymentsByMethod() {
	const r = random(69);
	const { pick } = r;
	const start = Date.UTC(2026, 9, 1);
	const digits = (n: number) =>
		Array.from({ length: n }, () => r.int(0, 9)).join('');
	return Array.from({ length: 24 }, (_, i) => {
		const who = r.person();
		const methods = {
			card: () => ({
				type: 'card',
				brand: pick(['visa', 'mastercard', 'amex']),
				last4: digits(4),
				expiry: `${String(r.int(1, 12)).padStart(2, '0')}/${r.int(27, 31)}`,
				holder: who.name
			}),
			paypal: () => ({
				type: 'paypal',
				email: who.email,
				payerId: digits(10)
			}),
			bank: () => ({
				type: 'bank_transfer',
				iban: `CZ${digits(2)} 0800 ${digits(4)} ${digits(4)} ${digits(4)} ${digits(4)}`,
				reference: `2026${String(i + 1).padStart(4, '0')}`
			}),
			cash: () => ({ type: 'cash', receivedBy: 'Store Brno' })
		};
		const kind =
			i === 17
				? 'cash'
				: pick<keyof typeof methods>(['card', 'card', 'paypal', 'bank']);
		const method = methods[kind]();
		return {
			id: `PAY-${String(5001 + i)}`,
			order: `ORD-2026${String(301 + i).padStart(5, '0')}`,
			customer: who.name,
			amount: cents(12 + r.small() * 600),
			currency: 'EUR',
			paidAt: new Date(r.time(start, 20 * DAY, MINUTE)).toISOString(),
			method
		};
	});
}

const PAYMENTS_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Payments',
	type: 'array',
	items: {
		type: 'object',
		required: ['id', 'amount', 'currency', 'method'],
		properties: {
			id: { type: 'string', title: 'Payment' },
			order: { type: 'string', title: 'Order' },
			customer: { type: 'string', title: 'Customer' },
			amount: {
				type: 'number',
				title: 'Amount',
				multipleOf: 0.01
			},
			currency: {
				type: 'string',
				enum: ['EUR', 'CZK'],
				title: 'Currency'
			},
			paidAt: {
				type: 'string',
				format: 'date-time',
				title: 'Paid'
			},
			method: {
				title: 'Paid by',
				description: 'How the customer paid: each way has its own fields',
				oneOf: [
					{ $ref: '#/$defs/card' },
					{ $ref: '#/$defs/bankTransfer' },
					{ $ref: '#/$defs/payPal' }
				]
			}
		}
	},
	$defs: {
		card: {
			title: 'Card',
			description: 'Charged to a payment card through the card gateway',
			type: 'object',
			required: ['type', 'brand', 'last4'],
			properties: {
				type: { const: 'card' },
				brand: {
					type: 'string',
					title: 'Brand',
					enum: ['visa', 'mastercard', 'amex'],
					'x-enumNames': ['Visa', 'Mastercard', 'American Express']
				},
				last4: {
					type: 'string',
					pattern: '^\\d{4}$',
					title: 'Last four digits'
				},
				expiry: { type: 'string', title: 'Expires' },
				holder: { type: 'string', title: 'Name on card' }
			}
		},
		bankTransfer: {
			title: 'Bank transfer',
			description:
				'Paid to the shop’s account; matched to the order by its reference',
			type: 'object',
			required: ['type', 'iban', 'reference'],
			properties: {
				type: { const: 'bank_transfer' },
				iban: { type: 'string', title: 'IBAN' },
				reference: {
					type: 'string',
					title: 'Variable symbol',
					description: 'The number the customer put on the transfer'
				}
			}
		},
		payPal: {
			title: 'PayPal',
			description: 'Paid from the customer’s PayPal account',
			type: 'object',
			required: ['type', 'email'],
			properties: {
				type: { const: 'paypal' },
				email: {
					type: 'string',
					format: 'email',
					title: 'PayPal account'
				},
				payerId: { type: 'string', title: 'Payer ID' }
			}
		}
	}
};

/**
 * Generates a webhook endpoint's recent deliveries, each carrying one event. Each event type has its own
 * fields under `data`, so the schema gives each type a branch; one event is of a type it doesn't know.
 */
function webhookDeliveries() {
	const r = random(70);
	const { pick } = r;
	const start = Date.UTC(2026, 10, 3, 8);
	let at = start;
	const event = (type: string, i: number) => {
		const who = r.person();
		const order = `ORD-2026${String(700 + i).padStart(5, '0')}`;
		const kinds: Record<string, () => object> = {
			'order.paid': () => ({
				order,
				amount: cents(20 + r.small() * 500),
				currency: 'EUR'
			}),
			'order.shipped': () => ({
				order,
				carrier: pick(['Zásilkovna', 'PPL', 'DPD']),
				tracking: `Z${r.int(100000000, 999999999)}`
			}),
			'refund.created': () => ({
				order,
				amount: cents(5 + r.small() * 200),
				reason: pick(['damaged', 'not_as_described', 'late'])
			}),
			'customer.updated': () => ({
				customer: who.name,
				changed: pick([['email'], ['address', 'phone'], ['name']])
			})
		};
		const data = kinds[type]?.() ?? { order, cancelledBy: 'customer' };
		return {
			id: `evt_${(0x1f3a2b + i * 7919).toString(16)}`,
			type,
			created: new Date(at).toISOString(),
			data
		};
	};
	const types = [
		'order.paid',
		'order.shipped',
		'refund.created',
		'customer.updated'
	];
	const deliveries = Array.from({ length: 14 }, (_, i) => {
		at += r.int(2, 90) * MINUTE;
		const type = i === 9 ? 'order.cancelled' : pick(types);
		const failed = r.chance(0.15);
		return {
			delivery: `dlv_${String(88100 + i)}`,
			attempt: failed ? r.int(2, 4) : 1,
			response: failed ? pick([500, 502, 504]) : 200,
			tookMs: Math.round(40 + r.small() * 900),
			event: event(type, i)
		};
	});
	return {
		endpoint: 'https://shop.example.com/hooks/payments',
		active: true,
		sampleEvent: event('order.paid', 99),
		deliveries
	};
}

const WEBHOOK_EVENT_DATA_ORDER = {
	order: { type: 'string', title: 'Order' }
};

const WEBHOOK_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Webhook deliveries',
	type: 'object',
	properties: {
		endpoint: {
			type: 'string',
			format: 'uri',
			title: 'Endpoint'
		},
		active: { type: 'boolean', title: 'Active' },
		sampleEvent: {
			$ref: '#/$defs/event',
			title: 'Sample event',
			description: 'What the shop sends when you press "Send test event"'
		},
		deliveries: {
			type: 'array',
			title: 'Deliveries',
			items: {
				type: 'object',
				required: ['delivery', 'response', 'event'],
				properties: {
					delivery: { type: 'string', title: 'Delivery' },
					attempt: {
						type: 'integer',
						minimum: 1,
						title: 'Attempt'
					},
					response: { type: 'integer', title: 'Response status' },
					tookMs: { type: 'integer', title: 'Took (ms)' },
					event: { $ref: '#/$defs/event' }
				}
			}
		}
	},
	$defs: {
		event: {
			title: 'Event',
			oneOf: [
				{ $ref: '#/$defs/orderPaid' },
				{ $ref: '#/$defs/orderShipped' },
				{ $ref: '#/$defs/refundCreated' },
				{ $ref: '#/$defs/customerUpdated' }
			]
		},
		envelope: {
			type: 'object',
			required: ['id', 'type', 'created', 'data'],
			properties: {
				id: { type: 'string', title: 'Event ID' },
				created: {
					type: 'string',
					format: 'date-time',
					title: 'Created'
				}
			}
		},
		orderPaid: {
			title: 'Order paid',
			description: 'The payment for an order went through',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'order.paid' },
				data: {
					type: 'object',
					required: ['order', 'amount'],
					properties: {
						...WEBHOOK_EVENT_DATA_ORDER,
						amount: { type: 'number', title: 'Amount' },
						currency: { type: 'string', title: 'Currency' }
					}
				}
			}
		},
		orderShipped: {
			title: 'Order shipped',
			description: 'The parcel left the warehouse',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'order.shipped' },
				data: {
					type: 'object',
					required: ['order', 'carrier'],
					properties: {
						...WEBHOOK_EVENT_DATA_ORDER,
						carrier: { type: 'string', title: 'Carrier' },
						tracking: { type: 'string', title: 'Tracking number' }
					}
				}
			}
		},
		refundCreated: {
			title: 'Refund created',
			description: 'Money is on its way back to the customer',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'refund.created' },
				data: {
					type: 'object',
					required: ['order', 'amount', 'reason'],
					properties: {
						...WEBHOOK_EVENT_DATA_ORDER,
						amount: { type: 'number', title: 'Refunded' },
						reason: {
							title: 'Reason',
							oneOf: [
								{ const: 'damaged', title: 'Arrived damaged' },
								{ const: 'not_as_described', title: 'Not as described' },
								{ const: 'late', title: 'Arrived late' }
							]
						}
					}
				}
			}
		},
		customerUpdated: {
			title: 'Customer updated',
			description: 'A customer changed their details',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'customer.updated' },
				data: {
					type: 'object',
					required: ['customer', 'changed'],
					properties: {
						customer: { type: 'string', title: 'Customer' },
						changed: {
							type: 'array',
							title: 'Changed fields',
							items: { type: 'string' }
						}
					}
				}
			}
		}
	}
};

const SHIPPING_API_SCHEMA = {
	$id: 'shipping-api.schema.json',
	title: 'Shipping API definitions',
	components: {
		schemas: {
			ShipmentPage: {
				type: 'object',
				properties: {
					data: {
						type: 'array',
						title: 'Shipments',
						items: { $ref: '#/components/schemas/Shipment' }
					},
					page: { $ref: '#/components/schemas/Page' }
				}
			},
			Shipment: {
				type: 'object',
				properties: {
					id: { type: 'string', title: 'Shipment' },
					trk: {
						type: 'string',
						title: 'Tracking number',
						description: 'The carrier’s, as printed on the label'
					},
					state: {
						type: 'string',
						title: 'State',
						enum: ['label_created', 'in_transit', 'delivered', 'exception'],
						'x-enumNames': [
							'Label created',
							'In transit',
							'Delivered',
							'Needs attention'
						]
					},
					from: { $ref: '#/components/schemas/Place', title: 'From' },
					to: { $ref: '#/components/schemas/Place', title: 'To' },
					kg: { type: 'number', title: 'Weight (kg)' },
					eta: {
						type: 'string',
						format: 'date-time',
						title: 'Expected',
						description: 'The carrier’s estimate; changes as the parcel moves'
					}
				}
			},
			Place: {
				type: 'object',
				properties: {
					cty: { type: 'string', title: 'City' },
					zip: { type: 'string', title: 'Postcode' }
				}
			},
			Page: {
				type: 'object',
				title: 'Page',
				properties: {
					n: { type: 'integer', title: 'Page' },
					of: { type: 'integer', title: 'Pages' },
					total: { type: 'integer', title: 'Shipments in all' }
				}
			}
		}
	}
};

/**
 * Generates an e-shop's order export as a spreadsheet would save it: a byte-order mark, quoted fields,
 * tags packed with semicolons, JSON in a metadata column, ZIP codes with leading zeros.
 */
function shopExportCsv(): string {
	const r = random(42);
	const { pick } = r;
	const start = Date.UTC(2026, 6, 1);
	const header = [
		'Order',
		'Placed',
		'Customer',
		'Email',
		'Zip',
		'Total',
		'Currency',
		'Paid',
		'Tags',
		'Metadata'
	];
	const rows = Array.from({ length: 60 }, (_, i) => {
		const person = r.person();
		const source = pick(['newsletter', 'search', 'search', 'social', 'direct']);
		const meta = r.chance(0.7)
			? JSON.stringify({
					source,
					...(source === 'newsletter' && { campaign: 'summer-sale' }),
					device: pick(['mobile', 'mobile', 'desktop', 'tablet'])
				})
			: '';
		return [
			`#${1201 + i}`,
			new Date(r.time(start, 30 * DAY, MINUTE))
				.toISOString()
				.replace('.000', ''),
			person.name,
			person.email,
			pick(['02134', '10115', '75001', '60601', '01067', '00100']),
			String(cents(15 + r.small() * 400)),
			pick(['EUR', 'EUR', 'USD']),
			r.chance(0.9) ? 'true' : 'false',
			pick([
				'',
				'gift',
				'gift;priority',
				'wholesale',
				'priority',
				'repeat;vip'
			]),
			meta
		];
	});
	return `${String.fromCharCode(0xfeff)}${csv([header, ...rows])}`;
}

/**
 * Generates a bank statement as banks' CSV exports write one: the account's details as `name;value`
 * lines, a blank line, then the transactions, with decimal commas and day-first dates.
 */
function bankStatementCsv(): string {
	const r = random(96);
	const { pick } = r;
	const day = (d: number) => `${String(d).padStart(2, '0')}.07.2026`;
	const money = (n: number) => n.toFixed(2).replace('.', ',');
	const kinds: [string, string, number, number][] = [
		['Card payment', 'Café Central', -3, -60],
		['Card payment', 'Grocery Market', -15, -140],
		['Incoming payment', 'Acme Consulting Ltd.', 900, 2400],
		['Outgoing payment', 'City Utilities', -40, -120],
		['Cash withdrawal', 'ATM Main Street', -50, -300]
	];
	const opening = 4218.35;
	let balance = opening;
	const rows = Array.from({ length: 18 }, (_, i) => {
		const [type, party, low, high] = pick(kinds);
		const amount = Math.round(r.between(low, high) * 100) / 100;
		balance += amount;
		return [
			day(1 + Math.floor((i * 30) / 18)),
			money(amount),
			party,
			type === 'Incoming payment' ? `Invoice 2026-${100 + i}` : '',
			type
		];
	});
	const details = [
		['account', '2900123456/2010'],
		['iban', 'CZ0720100000002900123456'],
		['currency', 'EUR'],
		['openingBalance', money(opening)],
		['closingBalance', money(balance)],
		['periodStart', day(1)],
		['periodEnd', day(31)]
	];
	const line = (cells: string[]) => cells.join(';');
	return [
		...details.map(line),
		'',
		line(['Date', 'Amount', 'Counterparty', 'Message', 'Type']),
		...rows.map(line),
		''
	].join('\n');
}

/** Generates a Node service logging with pino: one JSON object per line. */
function jsonLinesLog(): string {
	const r = random(43);
	const { pick } = r;
	const times = logTimes(r, 160, Date.UTC(2026, 9, 27, 8));
	const routes = [
		'/api/orders',
		'/api/orders',
		'/api/cart',
		'/api/login',
		'/api/pay',
		'/health'
	];
	const lines = times.map((time, i) => {
		const url = pick(routes);
		const slow = r.chance(0.06);
		const failed = url === '/api/pay' && r.chance(0.35);
		const ms = Math.round((slow ? 900 : 20) + r.small() * 400);
		const base = {
			time,
			pid: 4711,
			hostname: 'api-7c9f',
			reqId: `req-${(1000 + i).toString(36)}`
		};
		if (failed)
			return {
				level: 50,
				...base,
				msg: 'payment provider timed out',
				url,
				responseTime: ms + 3000,
				err: { type: 'TimeoutError', message: 'upstream timeout after 3000 ms' }
			};
		if (slow)
			return {
				level: 40,
				...base,
				msg: 'slow request',
				url,
				responseTime: ms
			};
		return {
			level: 30,
			...base,
			msg: 'request completed',
			url,
			method: url === '/api/pay' || url === '/api/login' ? 'POST' : 'GET',
			statusCode: 200,
			responseTime: ms
		};
	});
	return `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`;
}

/** Generates an Nginx access log in the Combined Log Format. */
function accessLog(): string {
	const r = random(44);
	const { pick } = r;
	const times = logTimes(r, 220, Date.UTC(2026, 9, 27, 8));
	const pages: [string, string, number][] = [
		['GET', '/', 5120],
		['GET', '/products', 18233],
		['GET', '/products/42', 9811],
		['GET', '/static/app.js', 152331],
		['GET', '/static/app.css', 23110],
		['POST', '/api/cart', 312],
		['GET', '/favicon.ico', 1150]
	];
	const agents = [
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36',
		'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
		'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
		'curl/8.9.1'
	];
	const ips = [
		'203.0.113.7',
		'198.51.100.23',
		'192.0.2.144',
		'203.0.113.92',
		'198.51.100.5'
	];
	const lines = times.map((t) => {
		const [method, path, size] = pick(pages);
		const missing = r.chance(0.05);
		const broken = !missing && r.chance(0.02);
		let status = method === 'POST' ? 201 : 200;
		let bytes = 153;
		if (missing) status = 404;
		else if (broken) [status, bytes] = [502, 157];
		else bytes = Math.round(size * r.between(0.9, 1.1));
		const referrer = path.startsWith('/static')
			? 'https://shop.example.com/'
			: '-';
		return `${pick(ips)} - - [${clfTime(t)}] "${method} ${missing ? '/old-sale' : path} HTTP/1.1" ${status} ${bytes} "${referrer}" "${pick(agents)}"`;
	});
	return `${lines.join('\n')}\n`;
}

/** Generates a Linux server's syslog (RFC 3164): logins, cron, the kernel, services restarting. */
function syslogLog(): string {
	const r = random(45);
	const { pick } = r;
	const times = logTimes(r, 90, Date.UTC(2026, 9, 27, 8));
	const events: (() => string)[] = [
		() =>
			`sshd[${r.int(2000, 2899)}]: Accepted publickey for deploy from 203.0.113.7 port ${r.int(40000, 59999)} ssh2`,
		() =>
			`sshd[${r.int(2000, 2899)}]: Failed password for invalid user admin from 192.0.2.66 port ${r.int(40000, 59999)} ssh2`,
		() => `CRON[${r.int(3000, 3899)}]: (root) CMD (/usr/local/bin/backup.sh)`,
		() => `systemd[1]: Started Session ${r.int(100, 499)} of User deploy.`,
		() =>
			`kernel: [${r.between(10000, 100000).toFixed(6)}] TCP: request_sock_TCP: Possible SYN flooding on port 443.`,
		() =>
			'systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL',
		() =>
			'systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.'
	];
	return `${times.map((t) => `${syslogTime(t)} web1 ${pick(events)()}`).join('\n')}\n`;
}

/** Generates a Spring service's Logback log: thread, logger, and a stack trace under each error. */
function javaLog(): string {
	const r = random(46);
	const times = logTimes(r, 70, Date.UTC(2026, 9, 27, 8));
	const lines: string[] = [];
	times.forEach((t, i) => {
		const thread = `http-nio-8080-exec-${r.int(1, 8)}`;
		const roll = r();
		if (i === 0) {
			lines.push(
				`${logbackTime(t)} INFO  [main] c.e.shop.ShopApplication - Started ShopApplication in 4.82 seconds`
			);
		} else if (roll < 0.08) {
			lines.push(
				`${logbackTime(t)} ERROR [${thread}] c.e.shop.pay.PaymentService - Charge failed for order ${880000 + i}`,
				'java.lang.IllegalStateException: card declined: insufficient funds',
				'\tat c.e.shop.pay.PaymentService.charge(PaymentService.java:118)',
				'\tat c.e.shop.pay.PaymentController.pay(PaymentController.java:54)',
				'\tat org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:885)'
			);
		} else if (roll < 0.2) {
			lines.push(
				`${logbackTime(t)} WARN  [${thread}] c.e.shop.stock.StockClient - Stock service slow: ${r.int(800, 2799)} ms`
			);
		} else if (roll < 0.35) {
			lines.push(
				`${logbackTime(t)} DEBUG [${thread}] c.e.shop.cart.CartService - Cart ${r.int(0, 89999)} has ${r.int(1, 6)} items`
			);
		} else {
			lines.push(
				`${logbackTime(t)} INFO  [${thread}] c.e.shop.order.OrderController - Order ${880000 + i} placed`
			);
		}
	});
	return `${lines.join('\n')}\n`;
}

/** Generates a Go service logging with slog's text handler: logfmt. */
function logfmtLog(): string {
	const r = random(47);
	const { pick } = r;
	const times = logTimes(r, 120, Date.UTC(2026, 9, 27, 8));
	const lines = times.map((t) => {
		const route = pick([
			'/v1/quotes',
			'/v1/quotes',
			'/v1/rates',
			'/v1/convert'
		]);
		const failed = r.chance(0.07);
		let level = 'ERROR';
		if (!failed) level = r.chance(0.1) ? 'WARN' : 'INFO';
		return logfmt([
			['time', new Date(t).toISOString()],
			['level', level],
			['msg', failed ? 'upstream rates feed unavailable' : 'request handled'],
			['method', 'GET'],
			['path', route],
			['status', failed ? 503 : 200],
			['duration', `${Math.round(4 + r.small() * 300)}ms`],
			['user_id', `u_${r.int(1000, 9999)}`]
		]);
	});
	return `${lines.join('\n')}\n`;
}

/**
 * Generates a shop's price list exported in September and October: prices move, stock changes, two
 * products are discontinued, three are new, the rows come out in another order, and October
 * adds a discount column.
 */
function priceLists(): { september: string; october: string } {
	const r = random(48);
	const products: [string, string, string, number][] = [
		['LMP-100', 'Desk lamp', 'Lighting', 49.9],
		['LMP-120', 'Floor lamp', 'Lighting', 129],
		['LMP-140', 'Wall light', 'Lighting', 79.5],
		['CHR-200', 'Office chair', 'Seating', 249],
		['CHR-210', 'Stool', 'Seating', 59],
		['CHR-220', 'Armchair', 'Seating', 399],
		['DSK-300', 'Standing desk', 'Desks', 549],
		['DSK-310', 'Writing desk', 'Desks', 289],
		['DSK-320', 'Corner desk', 'Desks', 369],
		['SHF-400', 'Bookshelf', 'Storage', 159],
		['SHF-410', 'Wall shelf', 'Storage', 39.9],
		['SHF-420', 'Filing cabinet', 'Storage', 219],
		['SHF-430', 'Storage box set', 'Storage', 24.9],
		['ACC-500', 'Monitor arm', 'Accessories', 119],
		['ACC-510', 'Cable tray', 'Accessories', 29.9],
		['ACC-520', 'Desk mat', 'Accessories', 34.5],
		['ACC-530', 'Footrest', 'Accessories', 44],
		['ACC-540', 'Laptop stand', 'Accessories', 54.9]
	];
	const stock = new Map(products.map(([sku]) => [sku, r.int(0, 59)]));
	const september = csv([
		['sku', 'name', 'category', 'price', 'stock'],
		...products.map(([sku, name, category, price]) => [
			sku,
			name,
			category,
			price,
			stock.get(sku)!
		])
	]);
	const discontinued = new Set(['CHR-220', 'SHF-430']);
	const repriced: Record<string, number> = {
		'LMP-100': 44.9,
		'CHR-200': 269,
		'DSK-300': 499,
		'ACC-510': 32.9
	};
	const october = [
		...products.filter(([sku]) => !discontinued.has(sku)),
		['LMP-150', 'Reading lamp', 'Lighting', 69],
		['DSK-330', 'Kids desk', 'Desks', 199],
		['ACC-550', 'Headphone hook', 'Accessories', 14.9]
	] as [string, string, string, number][];
	// Sorted by category, then name: the September file was by SKU.
	october.sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1]));
	return {
		september,
		october: csv([
			['sku', 'name', 'category', 'price', 'stock', 'discount'],
			...october.map(([sku, name, category, price]) => [
				sku,
				name,
				category,
				repriced[sku] ?? price,
				// Most stock stays put; some sells, some arrives.
				r.chance(0.7) ? (stock.get(sku) ?? 20) : r.int(0, 59),
				repriced[sku] && repriced[sku] < price ? 'autumn sale' : ''
			])
		])
	};
}

const SALES_HINTS = {
	revenue: {
		format: 'money',
		currency: 'EUR',
		aggregate: 'sum'
	},
	units: { aggregate: 'sum' }
};

const PRODUCTS: [string, string, number][] = [
	['WH-1001', 'Wireless Headphones', 149.99],
	['CF-2001', 'Organic Coffee Beans', 24.99],
	['RS-3001', 'Running Shoes', 129],
	['WB-4001', 'Water Bottle', 34.99],
	['MK-7001', 'Mechanical Keyboard', 159.99],
	['DL-1002', 'Desk Lamp', 49.99]
];

/** Orders whose cells hold objects, arrays of objects, and objects containing arrays. */
function nestedOrders(count: number) {
	const r = random(11);
	const { pick } = r;
	const start = Date.UTC(2026, 3, 1);
	return Array.from({ length: count }, (_, i) => {
		const person = r.person();
		const currency = pick(['EUR', 'USD']);
		const lineItems = Array.from({ length: r.int(1, 4) }, () => {
			const [sku, name, price] = pick(PRODUCTS);
			const quantity = r.int(1, 3);
			return {
				sku,
				name,
				quantity,
				unitPrice: price,
				total: cents(price * quantity)
			};
		});
		const placed = r.time(start, 150 * DAY);
		const status = pick(['paid', 'shipped', 'delivered', 'refunded']);
		const history = ['pending', 'paid', 'shipped', 'delivered']
			.slice(0, r.int(2, 4))
			.map((s, j) => ({
				status: s,
				at: new Date(placed + j * 36 * HOUR).toISOString()
			}));
		return {
			orderNumber: `ORD-${String(5000 + i)}`,
			placedAt: new Date(placed).toISOString(),
			status,
			customer: {
				id: r.int(7000, 7899),
				name: person.name,
				email: person.email,
				tier: pick(['bronze', 'silver', 'gold']),
				address: {
					street: `${r.int(1, 90)} Main St`,
					city: pick(CITIES),
					country: pick(['CZ', 'AT', 'DE', 'PL'])
				}
			},
			lineItems,
			payment: {
				method: pick(['card', 'bank transfer', 'paypal']),
				status: status === 'refunded' ? 'refunded' : 'captured',
				currency,
				amount: cents(lineItems.reduce((n, li) => n + li.total, 0)),
				card: {
					brand: pick(['visa', 'mastercard']),
					last4: String(r.int(1000, 9999))
				}
			},
			history,
			notes: r.chance(0.4)
				? ['Leave at the door', 'Gift wrap'].slice(0, r.int(1, 2))
				: []
		};
	});
}

const deep = (n: number): unknown =>
	n === 0 ? { bottom: true } : { level: n, next: deep(n - 1) };

const problemText = `{
	"tweetId": 1849263751093846017,
	"balanceCents": 92233720368547758070,
	"almostMax": 9007199254740993,
	"__proto__": { "polluted": true },
	"duplicate": "first",
	"duplicate": "second wins",
	"emptyString": "",
	"whitespace": "   ",
	"longText": "${'All work and no play makes Jack a dull boy. '.repeat(40).trim()}",
	"unicode": { "名前": "テスト", "emoji 🎉": "✓ done", "rtl": "مرحبا بالعالم", "zalgo": "Z̷̢a̶l̸g̵o" },
	"numbers": { "negativeZero": -0, "tiny": 1e-12, "huge": 1.7976931348623157e308, "amount": -42.5 },
	"notReallyJson": "{this is not json}",
	"jsonString": "[{\\"a\\":1},{\\"a\\":2}]",
	"mixedTable": [{ "a": 1 }, { "a": "one" }, { "a": null }, { "a": [1, 2] }, { "b": true }],
	"deep": ${JSON.stringify(deep(60))},
	"wide": ${JSON.stringify(Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`field${i}`, i * 3])))}
}
`;

const b64url = (o: unknown) =>
	Buffer.from(JSON.stringify(o)).toString('base64url');

/** Generates a product page's schema.org block: `<script type="application/ld+json">` as SEO plugins write it. */
function pageStructuredData() {
	const site = 'https://shop.example.com/';
	const page = `${site}kettles/stillwater-1-7l/`;
	const ref = (id: string) => ({ '@id': id });
	const reviewers = [
		['Ann Novak', 5, 'Boils fast and stays quiet.'],
		['Bob Smith', 4, 'Good kettle, the lid is a bit stiff.'],
		['Eva Horvat', 5, 'Third one we bought, for the office.']
	] as const;
	return {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': `${site}#organization`,
				name: 'Stillwater Home',
				url: site,
				logo: {
					'@type': 'ImageObject',
					'@id': `${site}#logo`,
					url: `${site}static/logo.png`,
					width: 512,
					height: 512
				},
				sameAs: [
					'https://www.facebook.com/stillwaterhome',
					'https://www.instagram.com/stillwaterhome'
				]
			},
			{
				'@type': 'WebSite',
				'@id': `${site}#website`,
				url: site,
				name: 'Stillwater Home',
				publisher: ref(`${site}#organization`),
				inLanguage: 'en-US'
			},
			{
				'@type': 'WebPage',
				'@id': page,
				url: page,
				name: 'Stillwater electric kettle 1.7 l',
				isPartOf: ref(`${site}#website`),
				breadcrumb: ref(`${page}#breadcrumb`),
				mainEntity: ref(`${page}#product`),
				datePublished: '2025-03-02T09:14:00+00:00',
				dateModified: '2026-10-21T16:40:12+00:00'
			},
			{
				'@type': 'BreadcrumbList',
				'@id': `${page}#breadcrumb`,
				itemListElement: [
					['Home', site],
					['Kettles', `${site}kettles/`],
					['Stillwater electric kettle 1.7 l', page]
				].map(([name, item], i) => ({
					'@type': 'ListItem',
					position: i + 1,
					name,
					item
				}))
			},
			{
				'@type': 'Product',
				'@id': `${page}#product`,
				name: 'Stillwater electric kettle 1.7 l',
				sku: 'SW-KT-170',
				gtin13: '8590000123457',
				brand: ref(`${site}#organization`),
				image: [`${site}static/kettles/sw-170-front.jpg`],
				offers: {
					'@type': 'Offer',
					price: '49.90',
					priceCurrency: 'USD',
					availability: 'https://schema.org/InStock',
					itemCondition: 'https://schema.org/NewCondition',
					seller: ref(`${site}#organization`),
					shippingDetails: {
						'@type': 'OfferShippingDetails',
						deliveryTime: {
							'@type': 'ShippingDeliveryTime',
							handlingTime: {
								'@type': 'QuantitativeValue',
								minValue: 0,
								maxValue: 1,
								unitCode: 'DAY'
							}
						}
					}
				},
				aggregateRating: {
					'@type': 'AggregateRating',
					ratingValue: '4.7',
					reviewCount: reviewers.length
				},
				review: reviewers.map(([name, rating, body]) => ({
					'@type': 'Review',
					author: { '@type': 'Person', name },
					reviewRating: { '@type': 'Rating', ratingValue: rating },
					reviewBody: body
				}))
			}
		]
	};
}

/** Generates a shop search the way a GraphQL storefront API answers it. */
function graphqlShop() {
	const r = random(21);
	const products = [
		'linen-tote-bag',
		'canvas-backpack',
		'waxed-cotton-wallet',
		'wool-beanie',
		'denim-apron',
		'leather-keyring'
	];
	const collections = ['Bags', 'Gifts', 'New in', 'Sale'];
	return {
		data: {
			search: {
				totalCount: 42,
				pageInfo: { hasNextPage: true, endCursor: 'eyJsYXN0IjoxMH0=' },
				nodes: products.map((handle, i) => ({
					__typename: 'Product',
					id: `gid://shopify/Product/${7421006350130 - i * 9876543}`,
					handle,
					title: handle
						.split('-')
						.map((w) => w[0].toUpperCase() + w.slice(1))
						.join(' '),
					priceRange: {
						minVariantPrice: {
							__typename: 'MoneyV2',
							amount: cents(r.between(19, 49)).toFixed(2),
							currencyCode: 'EUR'
						}
					},
					collections: {
						nodes: collections
							.filter((_, j) => (i + j) % 2 === 0)
							.map((title, j) => ({
								__typename: 'Collection',
								id: `gid://shopify/Collection/${400 + j}`,
								title
							}))
					},
					variants: {
						pageInfo: { hasNextPage: false },
						edges: ['Black', 'Navy'].map((color, j) => ({
							cursor: b64url({ i, j }),
							node: {
								__typename: 'ProductVariant',
								id: `gid://shopify/ProductVariant/${50000 + i * 10 + j}`,
								title: color,
								availableForSale: r.chance(0.8),
								price: {
									__typename: 'MoneyV2',
									amount: (24 + j * 5).toFixed(2),
									currencyCode: 'EUR'
								}
							}
						}))
					}
				}))
			}
		},
		extensions: {
			context: { country: 'SK', language: 'EN' },
			cost: { requestedQueryCost: 26 }
		}
	};
}

/** Generates strings that hold something else: a token, base64 JSON, images, CSS, SQL, HTML. */
function stringsWithContent() {
	const token = [
		b64url({
			alg: 'RS256',
			typ: 'JWT',
			kid: 'shop-2026'
		}),
		b64url({
			sub: 'c9f1e2',
			name: 'Ann Novák',
			email: 'ann@example.com',
			iat: 1792195200,
			exp: 1792198800,
			scope: 'openid email profile',
			realm_access: { roles: ['customer'] }
		}),
		'c2lnbmF0dXJlLW5vdC1jaGVja2Vk'
	].join('.');
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" rx="8" fill="#3987e5"/><text x="60" y="38" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">logo</text></svg>';
	// Holds a 2×2 red PNG, as bare base64 with no data: prefix.
	const png =
		'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DwHwyBNAMDAwMAQ+ID/TbTWNsAAAAASUVORK5CYII=';
	return {
		session: {
			accessToken: token,
			tokenType: 'Bearer',
			expiresIn: 300,
			state: Buffer.from(
				JSON.stringify({ returnTo: '/orders', nonce: 'x1y2' })
			).toString('base64')
		},
		branding: {
			logo: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
			favicon: png,
			themeCss:
				'.hs-button{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;margin:0;cursor:pointer;display:inline-block;font-weight:700;line-height:12px;text-align:center;background-color:#ff7a59;border-color:#ff7a59;color:#fff;border-radius:3px;padding:12px 24px}.hs-button:hover,.hs-button:focus{background-color:#ff8f73}@media (max-width:400px){.hs-form-field{width:100%}}'
		},
		report: {
			query:
				"SELECT o.id, o.total, c.email FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE o.created_at >= '2026-01-01' AND c.country = 'SK' ORDER BY o.total DESC LIMIT 50",
			emailTemplate:
				'<div class="mail"><h1>Your order shipped</h1><p>Hi {name}, your order <strong>{orderNumber}</strong> is on its way.</p><a href="{trackingUrl}">Track it</a></div>'
		},
		product: {
			id: 'gid://shopify/Product/7421006350130',
			price: { amount: '24.90', currencyCode: 'EUR' }
		}
	};
}

/** Generates numbers that are really dates, durations, sizes and IDs; and gains with losses. */
function numbersInDisguise() {
	const start = Date.UTC(2026, 9, 19, 9, 0);
	return {
		meetingDurationMillis: 1_200_000,
		availabilities: Array.from({ length: 8 }, (_, i) => ({
			startMillisUTC: start + i * 1_800_000,
			endMillisUTC: start + i * 1_800_000 + 1_200_000
		})),
		slotSizes: [
			[320, 50],
			[300, 250],
			[336, 280],
			[728, 90],
			[970, 250],
			[300, 600]
		],
		user: {
			email: 'de@example.com',
			roleIds: [6],
			hasAvatar: false
		},
		cities: [
			['Prague', 1200, 10],
			['Brno', -340, 40],
			['Vienna', 80, 25],
			['Berlin', -1500, 5],
			['Oslo', 0, 60],
			['Lisbon', 640, 33],
			['Warsaw', 2300, 18]
		].map(([city, profit, visits]) => ({
			city,
			profit,
			visits
		}))
	};
}

/** Generates units sold per product and month over two years: a row per product, a column per month. */
function monthlyUnits() {
	const r = random(33);
	return PRODUCTS.map(([sku, name]) => {
		const row: Record<string, unknown> = { sku, name };
		let total = 0;
		for (let m = 0; m < 24; m++) {
			const month = new Date(Date.UTC(2025, m, 1)).toISOString().slice(0, 7);
			total += row[month] = Math.round(r.between(40, 200));
		}
		row.total = total;
		return row;
	});
}

/** Maps the rows of the wide export that repeat an earlier order, by row index. */
const REPEATED_ORDERS: Record<number, number> = { 40: 10007, 90: 10063 };

/** Generates a BI-style export: 120 columns, and a few order IDs that appear twice. */
function wideExport() {
	const r = random(25);
	return Array.from({ length: 150 }, (_, i) => {
		// Rows 40 and 90 repeat earlier orders: the kind of thing the ID filter's
		// "duplicates only" finds.
		const order = REPEATED_ORDERS[i] ?? 10000 + i;
		const row: Record<string, unknown> = {
			orderId: order,
			region: ['EU', 'US', 'APAC'][i % 3],
			createdAt: new Date(Date.UTC(2026, 0, 1 + (i % 280))).toISOString()
		};
		for (let c = 1; c <= 117; c++)
			row[`metric_${String(c).padStart(3, '0')}`] = cents(r() * 100);
		return row;
	});
}

/** Generates an address book where a few old entries still have a fax: rarer than 1 in 20, so it starts hidden. */
function contacts() {
	const r = random(62);
	const COMPANIES = [
		'Novak Logistics',
		'Berg & Silva',
		'Horvat Print',
		'Kowalski Tools',
		'Svoboda Legal'
	];
	return Array.from({ length: 200 }, (_, i) => {
		const p = r.person();
		const phone = `+420 ${r.int(600, 799)} ${r.int(100, 999)} ${r.int(100, 999)}`;
		return {
			id: i + 1,
			name: p.name,
			email: p.email,
			phone,
			company: r.pick(COMPANIES),
			city: r.pick(CITIES),
			...(r.chance(1 / 40) && {
				fax: `+420 ${r.int(200, 599)} ${r.int(100, 999)} ${r.int(100, 999)}`
			})
		};
	});
}

/**
 * Generates customers from a CRM's API whose phone is empty three ways: never asked (no field), cleared
 * by support (`null`), left blank on a form (`""`).
 */
function customersWithPhones() {
	const r = random(63);
	const start = Date.UTC(2025, 0, 1);
	return Array.from({ length: 80 }, (_, i) => {
		const p = r.person();
		const phone = r.weighted<string | null | undefined>([
			[`+420 ${r.int(600, 799)} ${r.int(100, 999)} ${r.int(100, 999)}`, 14],
			[undefined, 2],
			[null, 3],
			['', 2]
		]);
		return {
			id: `C-${1000 + i}`,
			name: p.name,
			email: p.email,
			...(phone !== undefined && { phone }),
			city: r.pick(CITIES),
			signedUp: new Date(r.time(start, 600 * DAY, DAY))
				.toISOString()
				.slice(0, 10)
		};
	});
}

const LOG_LEVEL = {
	dev: 'debug',
	staging: 'info',
	prod: 'warn'
};

/**
 * Generates ten levels of tables inside tables: company → departments → projects → epics → sprints →
 * tasks → subtasks → commits → changed files → line diffs. Every level has a few rows, so
 * opening one row of the first table opens a table, which opens a table, all the way down.
 */
function deepNesting() {
	const r = random(49);
	const { pick } = r;
	const start = Date.UTC(2026, 0, 5);
	const sha = () =>
		Array.from({ length: 40 }, () => r.int(0, 15).toString(16)).join('');
	const VERBS = ['Add', 'Fix', 'Remove', 'Rename', 'Speed up', 'Test'];
	const THINGS = [
		'checkout total',
		'login redirect',
		'invoice export',
		'search filters',
		'cart badge',
		'address form'
	];
	const PATHS = [
		'src/cart/total.ts',
		'src/auth/session.ts',
		'src/invoices/export.ts',
		'src/search/filters.svelte',
		'src/ui/Badge.svelte',
		'src/forms/address.ts'
	];
	const CODE = [
		'const total = items.reduce((sum, i) => sum + i.price, 0);',
		'if (!session) return redirect(302, "/login");',
		'export const rows = invoices.map(toRow);',
		'let query = $state("");',
		'return count > 99 ? "99+" : String(count);',
		'zip = zip.trim().toUpperCase();'
	];
	const title = () => `${pick(VERBS)} ${pick(THINGS)}`;
	const lineDiffs = () =>
		Array.from({ length: r.int(2, 4) }, () => ({
			line: r.int(1, 240),
			op: pick(['+', '-', ' ']),
			text: pick(CODE)
		}));
	const changedFiles = () =>
		Array.from({ length: r.int(1, 2) }, () => {
			const lines = lineDiffs();
			return {
				path: pick(PATHS),
				additions: lines.filter((l) => l.op === '+').length,
				deletions: lines.filter((l) => l.op === '-').length,
				lines
			};
		});
	const commits = (at: number) =>
		Array.from({ length: r.int(1, 3) }, (_, i) => ({
			sha: sha(),
			author: r.person().email,
			committedAt: new Date(
				at + i * HOUR + r.int(0, 50) * MINUTE
			).toISOString(),
			message: title(),
			files: changedFiles()
		}));
	let taskNo = 100;
	const subtasks = (key: string, at: number) =>
		Array.from({ length: r.int(1, 2) }, (_, i) => ({
			key: `${key}-${i + 1}`,
			title: title(),
			done: r.chance(0.6),
			commits: commits(at + i * DAY)
		}));
	const tasks = (project: string, at: number) =>
		Array.from({ length: r.int(2, 3) }, () => {
			const key = `${project}-${++taskNo}`;
			return {
				key,
				title: title(),
				assignee: r.person().name,
				points: pick([1, 2, 3, 5, 8, 13]),
				status: pick(['done', 'in review', 'in progress', 'todo']),
				subtasks: subtasks(key, at + r.int(0, 8) * DAY)
			};
		});
	const sprints = (project: string, at: number) =>
		Array.from({ length: 2 }, (_, i) => {
			const from = at + i * 14 * DAY;
			return {
				name: `Sprint ${i + 1}`,
				from: new Date(from).toISOString().slice(0, 10),
				to: new Date(from + 13 * DAY).toISOString().slice(0, 10),
				goal: `Ship ${pick(THINGS)}`,
				tasks: tasks(project, from)
			};
		});
	const epics = (project: string, at: number) =>
		Array.from({ length: 2 }, (_, i) => ({
			name: `${pick(['Faster', 'Simpler', 'Safer', 'Cheaper'])} ${pick(THINGS)}`,
			owner: r.person().name,
			progress: round(r.between(0.1, 1), 2),
			sprints: sprints(project, at + i * 28 * DAY)
		}));
	const projects = (codes: string[]) =>
		codes.slice(0, r.int(2, 3)).map((code) => ({
			code,
			name: `${code} ${pick(['web shop', 'mobile app', 'billing', 'warehouse'])}`,
			budget: cents(r.between(20_000, 400_000)),
			epics: epics(code, start + r.int(0, 30) * DAY)
		}));
	const departments: [string, string[]][] = [
		['Engineering', ['SHOP', 'PAY', 'APP']],
		['Operations', ['WMS', 'ROUTE', 'SCAN']],
		['Finance', ['LEDG', 'TAX', 'PAYR']]
	];
	const company = (
		name: string,
		founded: number,
		country: string,
		depts: [string, string[]][]
	) => ({
		company: name,
		founded,
		country,
		departments: depts.map(([dept, codes]) => ({
			name: dept,
			head: r.person().name,
			headcount: r.int(8, 90),
			projects: projects(codes)
		}))
	});
	return [
		company('Northwind Parcel s.r.o.', 2009, 'CZ', departments),
		company('Lakeside Freight GmbH', 2016, 'AT', departments.slice(0, 2))
	];
}

/**
 * Generates a shareholder register where every column wants a different reading: short commit-style hashes,
 * notes in Markdown (tables and lists, over several lines), an amount whose currency changes row
 * by row (yen without decimals), and a JSON dump of past transfers.
 */
function shareholderRegistryCsv(count: number): string {
	const r = random(50);
	const { pick } = r;
	const start = Date.UTC(2019, 0, 1);
	const header = ['ID', 'Holder', 'Notes', 'Amount', 'Currency', 'Metadata'];
	const CLASSES = ['A', 'B', 'Preferred'];
	const day = () =>
		new Date(r.time(start, 7 * 365 * DAY, DAY)).toISOString().slice(0, 10);
	const rows = Array.from({ length: count }, () => {
		const id = Array.from({ length: 7 }, () => r.int(0, 15).toString(16)).join(
			''
		);
		const person = r.person();
		const currency = pick(['USD', 'EUR', 'JPY']);
		const amount =
			currency === 'JPY'
				? Math.round(r.small() * 90_000_000)
				: cents(r.small() * 600_000);
		const shareClass = pick(CLASSES);
		const transfers = Array.from({ length: r.int(0, 4) }, () => ({
			date: day(),
			from: r.person().name,
			to: person.name,
			shares: r.int(1, 400) * 25,
			legs: Array.from({ length: r.int(1, 2) }, () => ({
				class: pick(CLASSES),
				price: cents(r.between(4, 180)),
				currency
			}))
		}));
		const notes = pick([
			`**${shareClass} shares**, held directly.`,
			[
				`## ${person.name}`,
				'',
				`- Class ${shareClass}`,
				`- Voting: ${r.chance(0.7) ? 'yes' : 'no'}`,
				`- KYC checked ${day()}`
			].join('\n'),
			[
				'| Year | Dividend |',
				'| ---- | -------: |',
				...[2023, 2024, 2025].map(
					(y) => `| ${y} | ${cents(r.between(0.1, 3))} ${currency} |`
				),
				'',
				'_Paid to the registered address._'
			].join('\n'),
			'',
			`> Pledged to *${pick(['Raiffeisen', 'ČSOB', 'Mizuho', 'Citi'])}* until ${2026 + r.int(1, 4)}.\n\nSee \`pledge-${id}.pdf\`.`
		]);
		const metadata = JSON.stringify({
			holderEmail: person.email,
			class: shareClass,
			restricted: r.chance(0.2),
			transfers
		});
		return [id, person.name, notes, String(amount), currency, metadata];
	});
	return csv([header, ...rows]);
}

/**
 * Lists the kinds of value a spreadsheet rewrites when it opens a CSV, a column each, with values of
 * that kind and a note on what Excel does to the first (Excel for Microsoft 365, default settings,
 * opened and saved back).
 */
const SPREADSHEET_TRAPS: { name: string; values: string[]; note: string }[] = [
	{
		name: 'ZIP',
		values: ['00100', '01067', '10115', '02134'],
		note: 'ZIP 00100: Excel drops the leading zeroes and writes 100.'
	},
	{
		name: 'Order ID',
		values: [
			'1234567890123456789',
			'9876543210987654321',
			'1000000000000000001'
		],
		note: 'Order ID 1234567890123456789: Excel keeps 15 digits and shows 1.23457E+18. When you save it back, the last four digits are zeroes.'
	},
	{
		name: 'Card',
		values: ['4111111111111111', '5500005555555559', '6011000000000004'],
		note: 'Card 4111111111111111: Excel shows 4.11111E+15. When you save it back, the last digit is a zero.'
	},
	{
		name: 'Phone',
		values: ['+421900123456', '+420777123456', '+14155550123', '+442071234567'],
		note: 'Phone +421900123456: Excel reads a number, drops the + and shows 4.219E+11.'
	},
	{
		name: 'Date',
		values: ['2026-07-01', '2026-12-24', '2027-01-31', '2026-02-28'],
		note: 'Date 2026-07-01: Excel rewrites it in the computer’s own format, 7/1/2026 in the US.'
	},
	{
		name: 'US date',
		values: ['3/4/2026', '1/2/2026', '12/31/2026', '2/28/2026'],
		note: 'US date 3/4/2026: on a computer set to day-first dates, Excel reads 3 April, not March 4. There, 12/31/2026 stays text.'
	},
	{
		name: 'Part no.',
		values: ['03-04', '11-12', '01-02', '09-10'],
		note: 'Part no. 03-04: Excel reads a date and writes 4-Mar.'
	},
	{
		name: 'Gene',
		values: ['MARCH1', 'SEPT2', 'DEC1', 'OCT4'],
		note: 'Gene MARCH1: Excel writes 1-Mar. Geneticists renamed MARCH1 to MARCHF1 and SEPT2 to SEPTIN2 in 2020 because of it.'
	},
	{
		name: 'Product code',
		values: ['1E5', '2E3', '7E2', '9E1'],
		note: 'Product code 1E5: Excel reads 1 × 10⁵ and writes 1.00E+05.'
	},
	{
		name: 'Version',
		values: ['1.10', '2.0', '10.20', '3.00'],
		note: 'Version 1.10: Excel writes 1.1, a different version, and 3.00 as 3.'
	},
	{
		name: 'Size',
		values: ['1/2', '3/4', '5/8', '7/16'],
		note: 'Size 1/2: Excel reads a date and writes 2-Jan.'
	},
	{
		name: 'Time',
		values: ['08:05', '12:30', '23:59', '00:00'],
		note: 'Time 08:05: Excel writes 8:05.'
	},
	{
		name: 'Discount',
		values: ['12.5%', '5%', '100%', '0.5%'],
		note: 'Discount 12.5%: Excel stores 0.125 and writes 12.50%.'
	},
	{
		name: 'Active',
		values: ['true', 'false'],
		note: 'Active true: Excel writes TRUE.'
	},
	{
		name: 'Comment',
		values: ['=1+1', '-foo', 'call before 5pm', '=A1'],
		note: 'Comment =1+1: Excel runs it as a formula and writes 2. A comment starting with - (-foo) becomes #NAME?.'
	}
];

/** Draws `count` different full names, in the order drawn. */
function names(r: ReturnType<typeof random>, count: number): string[] {
	const seen = new Set<string>();
	while (seen.size < count) seen.add(r.person().name);
	return [...seen];
}

/** Generates a novel's characters as d3's force examples write them: `{ nodes, links }`, ids are names. */
function characterNetwork() {
	const r = random(51);
	const groups = [9, 12, 7, 10, 6, 8];
	const people = names(
		r,
		groups.reduce((a, b) => a + b, 0)
	);
	let at = 0;
	const nodes = groups.flatMap((size, g) =>
		people.slice(at, (at += size)).map((id) => ({ id, group: g + 1 }))
	);
	const links: { source: string; target: string; value: number }[] = [];
	nodes.forEach((a, i) =>
		nodes.slice(0, i).forEach((b) => {
			// Characters mostly meet within their own part of the story.
			if (r.chance(a.group === b.group ? 0.4 : 0.015))
				links.push({
					source: a.id,
					target: b.id,
					value: 1 + Math.floor(r.small() * 12)
				});
		})
	);
	return { nodes, links };
}

/** Generates a NetworkX node-link export (`json_graph.node_link_data`): numeric ids, the graph's own fields. */
function volunteerNetwork() {
	const r = random(52);
	const nodes = Array.from({ length: 30 }, (_, id) => ({
		club: id < 16 ? 'Kitchen' : 'Garden',
		id
	}));
	const links: { source: number; target: number }[] = [];
	nodes.forEach((a) =>
		nodes.slice(0, a.id).forEach((b) => {
			if (r.chance(a.club === b.club ? 0.25 : 0.03))
				links.push({ source: b.id, target: a.id });
		})
	);
	return {
		directed: false,
		multigraph: false,
		graph: { name: 'Volunteer rota' },
		nodes,
		links
	};
}

/** Generates a metro's lines as Cytoscape desktop exports them: stations placed on the map, an edge per hop. */
function metroMap() {
	const r = random(53);
	const PARTS = [
		['North', 'Old', 'Market', 'River', 'Castle', 'Park', 'Mill', 'Bridge'],
		['Square', 'Street', 'Gardens', 'Cross', 'Yard', 'Hill', 'Gate', 'Quay']
	];
	const stationNames = PARTS[0].flatMap((a) =>
		PARTS[1].map((b) => `${a} ${b}`)
	);
	const LINES = ['Red', 'Blue', 'Green', 'Yellow'];
	const nodes: {
		data: Record<string, unknown>;
		position: { x: number; y: number };
	}[] = [];
	const edges: { data: Record<string, unknown> }[] = [];
	// Every line crosses the centre at its own angle and stops at the one station there.
	let hub: string | undefined;
	LINES.forEach((line, l) => {
		const angle = (l / LINES.length) * Math.PI + r.between(-0.2, 0.2);
		const stops = r.int(10, 16);
		const middle = Math.floor(stops / 2);
		let previous: string | undefined;
		for (let s = 0; s < stops; s++) {
			const along =
				s === middle ? 0 : (s - middle) * 900 + r.between(-150, 150);
			const x = Math.round(
				Math.cos(angle) * along + (s === middle ? 0 : r.between(-200, 200))
			);
			const y = Math.round(
				Math.sin(angle) * along + (s === middle ? 0 : r.between(-200, 200))
			);
			const shared = s === middle ? hub : undefined;
			const id = shared ?? `n${nodes.length}`;
			if (s === middle) hub = id;
			if (!shared)
				nodes.push({
					data: {
						id,
						name: stationNames[nodes.length % stationNames.length],
						SUID: 1000 + nodes.length,
						selected: false
					},
					position: { x, y }
				});
			if (previous)
				edges.push({
					data: {
						id: `e${edges.length}`,
						source: previous,
						target: id,
						line,
						minutes: r.int(1, 4),
						interaction: line,
						selected: false
					}
				});
			previous = id;
		}
	});
	return {
		format_version: '1.0',
		generated_by: 'cytoscape-3.10.2',
		target_cytoscapejs_version: '~2.1',
		data: {
			name: 'Metro',
			SUID: 52,
			selected: true
		},
		elements: { nodes, edges }
	};
}

/** Generates a collaboration network as graphology serializes it: `key` and `attributes`, placed by a layout. */
function researchNetwork() {
	const r = random(54);
	const COUNTRIES = [
		'Czech Republic',
		'Germany',
		'Austria',
		'Poland',
		'Portugal',
		'Norway'
	];
	const TYPES = ['University', 'Research centre', 'Company', 'Public body'];
	const centres = COUNTRIES.map((_, i) => ({
		x: Math.cos((i / COUNTRIES.length) * 2 * Math.PI) * 600,
		y: Math.sin((i / COUNTRIES.length) * 2 * Math.PI) * 600
	}));
	const nodes = Array.from({ length: 360 }, (_, i) => {
		const c = r.int(0, COUNTRIES.length - 1);
		return {
			key: String(100 + i),
			attributes: {
				label: `${r.pick(PARTS_OF_NAMES)} ${r.pick(TYPES)} ${i}`,
				country: COUNTRIES[c],
				actor_type: r.pick(TYPES),
				x: round(centres[c].x + r.normal() * 120, 2),
				y: round(centres[c].y + r.normal() * 120, 2),
				size: round(1 + r.small() * 9, 2)
			}
		};
	});
	const edges = Array.from({ length: 1400 }, (_, i) => {
		const a = r.int(0, nodes.length - 1);
		// Mostly within a country.
		const near = nodes.filter(
			(n) => n.attributes.country === nodes[a].attributes.country
		);
		const b = r.chance(0.85)
			? near[r.int(0, near.length - 1)]
			: nodes[r.int(0, nodes.length - 1)];
		return {
			key: String(i),
			source: nodes[a].key,
			target: b.key,
			undirected: true
		};
	});
	return {
		attributes: {},
		options: {
			type: 'undirected',
			multi: true,
			allowSelfLoops: true
		},
		nodes,
		edges
	};
}
const PARTS_OF_NAMES = [
	'Applied',
	'Central',
	'National',
	'Northern',
	'Open',
	'Technical'
];

/** Lists airports with where they are: a flight's distance is the great circle between them. */
const AIRPORTS: [string, number, number][] = [
	['FRA', 50.03, 8.57],
	['AMS', 52.31, 4.76],
	['MUC', 48.35, 11.79],
	['VIE', 48.11, 16.57],
	['PRG', 50.1, 14.26],
	['WAW', 52.17, 20.97],
	['CPH', 55.62, 12.65],
	['ZRH', 47.46, 8.55],
	['BER', 52.37, 13.5],
	['LIS', 38.77, -9.13],
	['OSL', 60.19, 11.1],
	['BUD', 47.44, 19.26],
	['ARN', 59.65, 17.92],
	['HEL', 60.32, 24.96],
	['ATH', 37.94, 23.94],
	['BTS', 48.17, 17.21],
	['KRK', 50.08, 19.78],
	['BRQ', 49.15, 16.69],
	['RIX', 56.92, 23.97],
	['LJU', 46.22, 14.46]
];

/** Generates flights as a table: origin and destination share their airports, so the rows make a network. */
function flights() {
	const r = random(55);
	const start = Date.UTC(2026, 0, 1);
	const km = (
		[, lat1, lon1]: (typeof AIRPORTS)[number],
		[, lat2, lon2]: (typeof AIRPORTS)[number]
	) => {
		const rad = Math.PI / 180;
		const a =
			Math.sin(((lat2 - lat1) * rad) / 2) ** 2
			+ Math.cos(lat1 * rad)
				* Math.cos(lat2 * rad)
				* Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
		return Math.round(2 * 6371 * Math.asin(Math.sqrt(a)));
	};
	return Array.from({ length: 1500 }, () => {
		const from = r.pick(AIRPORTS);
		let to = r.pick(AIRPORTS);
		while (to === from) to = r.pick(AIRPORTS);
		return {
			date: new Date(r.time(start, 90 * DAY, 5 * MINUTE))
				.toISOString()
				.slice(0, 16)
				.replace('T', ' '),
			// Most leave on time or a little early; a few are very late.
			delay: Math.round(r.small() * 120 - 8),
			distance: km(from, to),
			origin: from[0],
			destination: to[0]
		};
	});
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

/**
 * Generates an RSS 2.0 feed (rssboard.org's specification): the channel's own fields, then items with a
 * GUID, categories (several on some), an author in Dublin Core and, on the podcast episodes, an
 * enclosure. Descriptions hold HTML, escaped or in CDATA, as feeds write it.
 */
function rssFeed(): string {
	const r = random(73);
	const posts: [string, string[]][] = [
		['Version 4.2 ships with offline sync', ['Releases']],
		['How we cut cold starts in half', ['Engineering']],
		['Meet the people behind the translations', ['Community']],
		['Patch for the session cookie issue', ['Security', 'Releases']],
		['Episode: what local-first means to us', ['Podcast']],
		['Dark mode, finally', ['Releases']],
		['Profiling a 100k-row table', ['Engineering']],
		['Our first community meetup in Brno', ['Community']],
		['Episode: shipping a browser extension', ['Podcast', 'Engineering']],
		['Why we dropped the backend', ['Engineering', 'Security']],
		['Keyboard shortcuts for everything', ['Releases']],
		['Episode: designing for screen readers', ['Podcast']]
	];
	let t = Date.UTC(2026, 10, 10, 9);
	const items = posts.map(([title, categories], i) => {
		t -= r.int(1, 5) * DAY + r.int(0, 8) * HOUR;
		const link = `https://blog.example.org/${slug(title)}`;
		const episode = title.startsWith('Episode');
		const author = r.person();
		const summary = `${title}: <b>${r.int(2, 9)} minute</b> read.`;
		return xmlElement('item', {}, [
			xmlElement('title', {}, xmlText(title)),
			xmlElement('link', {}, link),
			xmlElement(
				'description',
				{},
				i % 3 === 0 ? `<![CDATA[<p>${summary}</p>]]>` : xmlText(summary)
			),
			...categories.map((c) => xmlElement('category', {}, c)),
			xmlElement('dc:creator', {}, xmlText(author.name)),
			xmlElement('pubDate', {}, new Date(t).toUTCString()),
			xmlElement('guid', { isPermaLink: 'true' }, link),
			...(episode
				? [
						xmlElement('enclosure', {
							url: `https://cdn.example.org/podcast/${slug(title)}.mp3`,
							length: r.int(18, 60) * 1_000_000,
							type: 'audio/mpeg'
						})
					]
				: [])
		]);
	});
	const channel = xmlElement('channel', {}, [
		xmlElement('title', {}, 'Example Blog'),
		xmlElement('link', {}, 'https://blog.example.org/'),
		xmlElement(
			'description',
			{},
			'Releases, engineering notes and the podcast'
		),
		xmlElement('language', {}, 'en-us'),
		xmlElement(
			'lastBuildDate',
			{},
			new Date(Date.UTC(2026, 10, 10, 9)).toUTCString()
		),
		xmlElement('atom:link', {
			href: 'https://blog.example.org/feed.xml',
			rel: 'self',
			type: 'application/rss+xml'
		}),
		'<!-- Minutes a reader may cache the feed for -->',
		xmlElement('ttl', {}, '60'),
		...items
	]);
	return `${XML_DECLARATION}\n${xmlElement(
		'rss',
		{
			version: '2.0',
			'xmlns:atom': 'http://www.w3.org/2005/Atom',
			'xmlns:dc': 'http://purl.org/dc/elements/1.1/'
		},
		[channel]
	)}\n`;
}

/**
 * Generates a JUnit XML report as Maven Surefire and Gradle write it: suites with their counts and times as
 * attributes, cases that passed (empty), failed (a message, a type, the stack trace as text) or
 * were skipped, and a suite's captured output.
 */
function junitReport(): string {
	const r = random(74);
	const suites = [
		[
			'orders.CartTest',
			[
				'addsItem',
				'removesItem',
				'mergesDuplicates',
				'emptiesCart',
				'keepsCouponOnReload'
			]
		],
		['orders.PriceTest', ['roundsHalfUp', 'appliesVat', 'convertsCurrency']],
		[
			'orders.CheckoutIT',
			[
				'paysByCard',
				'paysByTransfer',
				'declinesExpiredCard',
				'retriesOnTimeout',
				'sendsReceipt',
				'reservesStock'
			]
		],
		[
			'users.LoginTest',
			['acceptsPassword', 'locksAfterFiveFailures', 'refreshesToken']
		],
		['users.ProfileTest', ['savesAvatar']]
	] as const;
	let total = {
		tests: 0,
		failures: 0,
		skipped: 0,
		time: 0
	};
	let at = Date.UTC(2026, 10, 10, 8, 0, 0);
	const stamp = (t: number) => new Date(t).toISOString().slice(0, 19);
	const xmlSuites = suites.map(([suite, names]) => {
		let failures = 0;
		let skipped = 0;
		let suiteTime = 0;
		const cases = names.map((name) => {
			if (name === 'paysByTransfer' || name === 'declinesExpiredCard') {
				skipped++;
				return xmlElement(
					'testcase',
					{
						name,
						classname: suite,
						time: 0
					},
					[
						xmlElement('skipped', {
							message: 'Disabled until the payment sandbox is back'
						})
					]
				);
			}
			const time = round(
				suite.endsWith('IT') ? r.between(0.4, 3.5) : r.small() * 0.2,
				3
			);
			suiteTime += time;
			if (r() < 0.15) {
				failures++;
				const [expected, actual] = [r.int(1, 5), r.int(6, 9)];
				const message = `expected: <${expected}> but was: <${actual}>`;
				const trace = [
					`org.opentest4j.AssertionFailedError: ${message}`,
					`\tat org.junit.jupiter.api.AssertionUtils.fail(AssertionUtils.java:55)`,
					`\tat ${suite}.${name}(${suite.split('.')[1]}.java:${r.int(20, 140)})`
				].join('\n');
				return xmlElement(
					'testcase',
					{
						name,
						classname: suite,
						time
					},
					[
						xmlElement(
							'failure',
							{ message, type: 'org.opentest4j.AssertionFailedError' },
							xmlText(trace)
						)
					]
				);
			}
			return xmlElement('testcase', {
				name,
				classname: suite,
				time
			});
		});
		suiteTime = round(suiteTime, 3);
		total = {
			tests: total.tests + names.length,
			failures: total.failures + failures,
			skipped: total.skipped + skipped,
			time: round(total.time + suiteTime, 3)
		};
		const timestamp = stamp(at);
		at += Math.ceil(suiteTime) * 1000;
		return xmlElement(
			'testsuite',
			{
				name: suite,
				tests: names.length,
				failures,
				errors: 0,
				skipped,
				time: suiteTime,
				timestamp,
				hostname: 'ci-runner-3'
			},
			[
				xmlElement('properties', {}, [
					xmlElement('property', { name: 'java.version', value: '21.0.5' }),
					xmlElement('property', { name: 'os.name', value: 'Linux' })
				]),
				...cases,
				...(suite.endsWith('IT')
					? [
							xmlElement(
								'system-out',
								{},
								'<![CDATA[Started sandbox on port 8089\nStopped sandbox]]>'
							)
						]
					: [])
			]
		);
	});
	return `${XML_DECLARATION}\n${xmlElement(
		'testsuites',
		{
			name: 'orders-service',
			...total,
			errors: 0
		},
		xmlSuites
	)}\n`;
}

/** Generates a sitemap (sitemaps.org protocol 0.9): one `url` a page, its last change, how often and how much it matters. */
function sitemap(): string {
	const r = random(75);
	const sections: [string, string[], string, number][] = [
		['', [''], 'daily', 1],
		[
			'products/',
			[
				'desks',
				'chairs',
				'lamps',
				'shelves',
				'monitor-arms',
				'cable-trays',
				'footrests',
				'whiteboards'
			],
			'weekly',
			0.8
		],
		[
			'guides/',
			[
				'standing-desk-setup',
				'choosing-a-chair',
				'lighting-your-desk',
				'cable-management',
				'small-office-layouts'
			],
			'monthly',
			0.6
		],
		[
			'help/',
			['shipping', 'returns', 'warranty', 'assembly', 'contact'],
			'yearly',
			0.4
		],
		['about/', ['', 'careers', 'press'], 'yearly', 0.3]
	];
	const urls = sections.flatMap(([dir, pages, changefreq, priority]) =>
		pages.map((page) => {
			const lastmod = new Date(
				Date.UTC(2026, 10, 10)
					- r.int(0, changefreq === 'yearly' ? 300 : 40) * DAY
			)
				.toISOString()
				.slice(0, 10);
			return xmlElement('url', {}, [
				xmlElement('loc', {}, `https://shop.example.com/${dir}${page}`),
				xmlElement('lastmod', {}, lastmod),
				xmlElement('changefreq', {}, changefreq),
				xmlElement('priority', {}, priority.toFixed(1))
			]);
		})
	);
	return `${XML_DECLARATION}\n${xmlElement(
		'urlset',
		{ xmlns: 'http://www.sitemaps.org/schemas/sitemap/0.9' },
		urls
	)}\n`;
}

/**
 * Generates a Maven project file (POM 4.0.0): coordinates, properties, dependencies with their scopes, and
 * build plugins with their configuration. Its comments explain the elements under them.
 */
function mavenPom(): string {
	const dependency = (
		groupId: string,
		artifactId: string,
		version?: string,
		scope?: string
	) =>
		xmlElement('dependency', {}, [
			xmlElement('groupId', {}, groupId),
			xmlElement('artifactId', {}, artifactId),
			...(version ? [xmlElement('version', {}, version)] : []),
			...(scope ? [xmlElement('scope', {}, scope)] : [])
		]);
	const plugin = (
		artifactId: string,
		version: string,
		configuration: string[]
	) =>
		xmlElement('plugin', {}, [
			xmlElement('groupId', {}, 'org.apache.maven.plugins'),
			xmlElement('artifactId', {}, artifactId),
			xmlElement('version', {}, version),
			xmlElement('configuration', {}, configuration)
		]);
	const project = xmlElement(
		'project',
		{
			xmlns: 'http://maven.apache.org/POM/4.0.0',
			'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
			'xsi:schemaLocation':
				'http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd'
		},
		[
			xmlElement('modelVersion', {}, '4.0.0'),
			'<!-- What other projects depend on this one by -->',
			xmlElement('groupId', {}, 'org.example.shop'),
			xmlElement('artifactId', {}, 'orders-service'),
			xmlElement('version', {}, '2.4.0-SNAPSHOT'),
			xmlElement('packaging', {}, 'jar'),
			xmlElement('name', {}, 'Orders service'),
			'<!-- Versions used in more than one place below -->',
			xmlElement('properties', {}, [
				xmlElement('java.version', {}, '21'),
				xmlElement('project.build.sourceEncoding', {}, 'UTF-8'),
				xmlElement('spring-boot.version', {}, '3.3.5'),
				xmlElement('testcontainers.version', {}, '1.20.3')
			]),
			xmlElement('dependencies', {}, [
				dependency(
					'org.springframework.boot',
					'spring-boot-starter-web',
					'${spring-boot.version}'
				),
				dependency(
					'org.springframework.boot',
					'spring-boot-starter-data-jpa',
					'${spring-boot.version}'
				),
				dependency('org.postgresql', 'postgresql', '42.7.4', 'runtime'),
				dependency(
					'com.fasterxml.jackson.datatype',
					'jackson-datatype-jsr310',
					'2.18.1'
				),
				'<!-- Only on the test classpath: not shipped -->',
				dependency('org.junit.jupiter', 'junit-jupiter', '5.11.3', 'test'),
				dependency(
					'org.testcontainers',
					'postgresql',
					'${testcontainers.version}',
					'test'
				),
				dependency('org.mockito', 'mockito-core', '5.14.2', 'test')
			]),
			xmlElement('build', {}, [
				xmlElement('plugins', {}, [
					plugin('maven-compiler-plugin', '3.13.0', [
						xmlElement('release', {}, '${java.version}'),
						xmlElement('parameters', {}, 'true')
					]),
					plugin('maven-surefire-plugin', '3.5.2', [
						xmlElement('includes', {}, [
							xmlElement('include', {}, '**/*Test.java')
						]),
						xmlElement('redirectTestOutputToFile', {}, 'true')
					]),
					plugin('maven-failsafe-plugin', '3.5.2', [
						xmlElement('includes', {}, [
							xmlElement('include', {}, '**/*IT.java')
						])
					])
				])
			])
		]
	);
	return `${XML_DECLARATION}\n${project}\n`;
}

/** Holds Kubernetes manifests, several documents in one file, the comments explaining the keys under them. */
const KUBERNETES_MANIFESTS = `# The shop's web front end and the cache behind it.
apiVersion: v1
kind: Service
metadata:
  name: cache
  labels:
    app: shop
    tier: backend
spec:
  ports:
    - port: 6379
      targetPort: 6379
  selector:
    app: shop
    tier: backend
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: cache
spec:
  selector:
    matchLabels:
      app: shop
      tier: backend
  # One copy: the cache can be rebuilt, so it isn't replicated.
  replicas: 1
  template:
    metadata:
      labels:
        app: shop
        tier: backend
    spec:
      containers:
        - name: cache
          image: valkey/valkey:8 # any Redis-compatible server
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
          ports:
            - containerPort: 6379
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: web-settings
data:
  # Where the web front end finds the cache.
  CACHE_HOST: cache
  CURRENCY: EUR
  ITEMS_PER_PAGE: '48'
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  selector:
    matchLabels:
      app: shop
      tier: frontend
  # Three copies, so one can restart during a release.
  replicas: 3
  template:
    metadata:
      labels:
        app: shop
        tier: frontend
    spec:
      containers:
        - name: web
          image: registry.example.com/shop/web:2.14.0
          envFrom:
            - configMapRef:
                name: web-settings
          resources:
            requests:
              cpu: 250m
              memory: 256Mi
            limits:
              memory: 512Mi
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: web
  labels:
    app: shop
    tier: frontend
spec:
  # Reachable from outside the cluster.
  type: LoadBalancer
  ports:
    - port: 80
      targetPort: 8080
  selector:
    app: shop
    tier: frontend
`;

/** Lists examples too big for the repository; written locally and gitignored. */
const HUGE = ['01-tables/07-huge-table.json'];

const KEYED_RECORDS = {
	'cs-CZ': {
		language: 'Czech',
		speakers: 10700000,
		rtl: false,
		coverage: 0.98
	},
	'de-DE': {
		language: 'German',
		speakers: 95000000,
		rtl: false,
		coverage: 1
	},
	'ar-SA': {
		language: 'Arabic',
		speakers: 274000000,
		rtl: true,
		coverage: 0.61
	},
	'pl-PL': {
		language: 'Polish',
		speakers: 40000000,
		rtl: false,
		coverage: 0.87
	}
};

const ROWS_WITH_HEADER = [
	['region', 'quarter', 'revenue', 'growthRate'],
	['EU', 'Q1', 1250000, 0.042],
	['EU', 'Q2', 1310000, 0.048],
	['US', 'Q1', 2100000, -0.012],
	['US', 'Q2', 2240000, 0.067]
];

const PAGINATED_RESPONSE = {
	meta: {
		page: 1,
		perPage: 3,
		totalCount: 1287,
		requestId: 'req_8f2a91',
		elapsedMs: 42
	},
	links: {
		self: 'https://api.example.com/v1/files?page=1',
		next: 'https://api.example.com/v1/files?page=2'
	},
	items: [
		{
			id: 'f_1',
			name: 'invoice-2026-09.pdf',
			sizeBytes: 482113,
			mimeType: 'application/pdf',
			updatedAt: '2026-09-30T16:02:11Z',
			shared: true
		},
		{
			id: 'f_2',
			name: 'logo.svg',
			sizeBytes: 5320,
			mimeType: 'image/svg+xml',
			updatedAt: '2026-08-14T08:40:00Z',
			shared: false
		},
		{
			id: 'f_3',
			name: 'backup.tar.gz',
			sizeBytes: 7340032000,
			mimeType: 'application/gzip',
			updatedAt: '2026-10-01T02:00:00Z',
			shared: false
		}
	]
};

const SCHEMA_REFS = {
	openapi: '3.1.0',
	info: { title: 'Pet shop', version: '1.0.0' },
	paths: {
		'/pets': {
			get: {
				summary: 'List pets',
				parameters: [{ $ref: '#/components/parameters/Limit' }],
				responses: {
					200: {
						description: 'OK',
						content: {
							'application/json': {
								schema: {
									type: 'array',
									items: { $ref: '#/components/schemas/Pet' }
								}
							}
						}
					},
					default: { $ref: '#/components/responses/Problem' }
				}
			}
		},
		'/pets/{id}': {
			get: {
				summary: 'Get a pet',
				responses: {
					200: {
						description: 'OK',
						content: {
							'application/json': {
								schema: {
									$ref: '#/components/schemas/Pet',
									description: 'The pet, with its owner'
								}
							}
						}
					},
					404: { $ref: '#/components/responses/NotFound' }
				}
			}
		}
	},
	components: {
		schemas: {
			Pet: {
				type: 'object',
				required: ['id', 'name'],
				properties: {
					id: { type: 'integer' },
					name: { type: 'string' },
					owner: { $ref: '#/components/schemas/Owner' }
				}
			},
			Owner: {
				type: 'object',
				properties: {
					name: { type: 'string' },
					pets: {
						type: 'array',
						items: { $ref: '#/components/schemas/Pet' }
					}
				}
			}
		},
		parameters: {
			Limit: {
				name: 'limit',
				in: 'query',
				schema: { type: 'integer', maximum: 100 }
			}
		},
		responses: {
			Problem: { description: 'Something went wrong' }
		}
	}
};

const DOTNET_REFERENCES = {
	$id: '1',
	customers: {
		$id: '2',
		$values: [
			{
				$id: '3',
				id: 7,
				name: 'Ann Novak',
				city: 'Prague'
			},
			{
				$id: '4',
				id: 8,
				name: 'Bob Smith',
				city: 'Vienna'
			}
		]
	},
	orders: {
		$id: '5',
		$values: [
			{
				$id: '6',
				id: 1001,
				total: 120.5,
				currency: 'EUR',
				customer: { $ref: '3' }
			},
			{
				$id: '7',
				id: 1002,
				total: 89,
				currency: 'EUR',
				customer: { $ref: '4' }
			},
			{
				$id: '8',
				id: 1003,
				total: 15.99,
				currency: 'EUR',
				customer: { $ref: '3' }
			}
		]
	}
};

/**
 * Generates the page on API responses: the shapes APIs send data in, each a block as the API
 * returns it, and what the page makes of it.
 */
function apiResponseTutorial(): Example {
	const page = markdownPage([
		`# Reading an API response

What an API sends back is rarely the table you want. The rows sit inside an envelope, objects refer to each other, and each tool writes its own wrappers. Each block below is a response as an API returns it, shown the way the page reads it: paste one of your own and it reads the same.

## Rows inside an envelope

A list endpoint that pages its results: the paging details first, the files under \`items\`. The envelope's fields show above the rows, the rows as a table. Sizes read as sizes and times as times, from the field names.`,
		json(PAGINATED_RESPONSE, 'envelope'),
		`## Records keyed by their ID

Some APIs send an object instead of a list, each record under its own key: here a locale code. Records that share their fields are a table all the same, the key its first column.`,
		json(KEYED_RECORDS, 'keyed'),
		`## Rows as arrays

A report API may send each row as an array, the first one naming the columns. The first row becomes the headings.`,
		json(ROWS_WITH_HEADER, 'arrays'),
		`## GraphQL

A GraphQL response wraps every list in a connection, \`edges\` of \`node\`s, and names each object's type in \`__typename\`. The page unwraps the connections into plain lists and reads \`MoneyV2\` prices as money. The **One part of a response** example shows only the products, picked out with a \`select\` hint.`,
		json(graphqlShop(), 'graphql'),
		`## Objects that refer to each other

.NET's \`ReferenceHandler.Preserve\` writes each object once with an \`$id\`, and every repeat of it as \`{"$ref": "3"}\`. The \`$values\` wrappers become plain lists, and each reference opens the customer it names.`,
		json(DOTNET_REFERENCES, 'dotnet'),
		`An OpenAPI description refers to its parts with JSON Pointers, such as \`#/components/schemas/Pet\`. Each opens what it points at, within the block. A pointer to a part that isn't there says so.`,
		json(SCHEMA_REFS, 'openapi'),
		`A web page's structured data, JSON-LD as SEO plugins write it, names its nodes by \`@id\` and links them the same way. Each link opens the node it names; an address outside the page stays a link.`,
		json(pageStructuredData(), 'json-ld')
	]);
	return {
		file: '00-getting-started/04-reading-an-api-response',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		labels: {
			speakers: { cs: 'Mluvčí', sk: 'Hovoriaci', uk: 'Носії' },
			rtl: {
				en: 'Right to left',
				cs: 'Zprava doleva',
				sk: 'Sprava doľava',
				uk: 'Справа наліво'
			},
			coverage: { cs: 'Pokrytí', sk: 'Pokrytie', uk: 'Покриття' }
		}
	};
}

const USER_PROFILE = {
	id: 4821,
	username: 'cleo.berg',
	displayName: 'Cleo Berg',
	email: 'cleo@example.com',
	avatar: 'https://i.pravatar.cc/120?img=47',
	homepage: 'https://cleo.example.com',
	role: 'admin',
	status: 'active',
	verified: true,
	createdAt: '2023-04-12T09:15:00Z',
	lastLoginAt: 1760340000,
	favoriteColor: '#7c3aed',
	roles: ['admin', 'billing', 'support'],
	address: {
		street: 'Vinohradská 12',
		city: 'Prague',
		zip: '12000',
		country: 'CZ',
		lat: 50.0755381,
		lng: 14.4378005
	},
	settings: {
		theme: 'dark',
		language: 'cs',
		notifications: {
			email: true,
			sms: false,
			push: true
		},
		quietHours: { from: '22:00', to: '07:00' }
	},
	bio: 'Runs the support desk.\nLikes long hikes and short meetings.',
	subscription: {
		plan: 'pro',
		priceMonthly: 19,
		currency: 'EUR',
		renewsOn: '2026-11-01'
	}
};

const JSON_IN_A_STRING = {
	webhook: 'order.updated',
	deliveries: [
		{
			id: 'evt_01',
			status: 'success',
			responseCode: 200,
			durationMs: 184,
			payload:
				'{"orderId":100231,"status":"shipped","amount":129.9,"currency":"EUR"}'
		},
		{
			id: 'evt_02',
			status: 'failed',
			responseCode: 503,
			durationMs: 30012,
			payload:
				'{"orderId":100232,"status":"cancelled","amount":0,"currency":"EUR"}',
			error: 'Upstream timed out'
		}
	],
	config:
		'{"retries":3,"backoff":"exponential","endpoints":["https://hooks.example.com/a"]}'
};

/** Holds look-alike values: the second row's login, site and attachment each hide something. */
const LOOK_ALIKES = [
	{ login: 'admin', site: 'paypal.com', attachment: 'invoice.pdf' },
	// A zero-width space, a Cyrillic a, a character that turns the text's direction.
	{
		login: 'admin\u200b',
		site: 'p\u0430ypal.com',
		attachment: 'invoice\u202efdp.exe'
	}
];

/**
 * Generates the page on values: what the page reads out of plain strings and numbers (dates,
 * sizes, links, tokens, embedded JSON, series), and what it marks (empty values, hidden characters).
 */
function valuesTutorial(): Example {
	const page = markdownPage([
		`# Values that read themselves

Data rarely says what its values are. A number may be a date, a size or a price; a string may hold JSON, a token or a picture. The page reads each value from its field's name and its form, and shows it as what it is. Each block below is data as it comes; hover a value for what the data holds.

## A record

One user's profile. The avatar shows, the home page and e-mail are links, the address opens on a map, \`lastLoginAt\` is a moment though it is a plain number, and the colour is a swatch.`,
		json(USER_PROFILE, 'profile'),
		`## Numbers in disguise

Milliseconds since 1970 under a key that says so, durations, sizes, IDs, a pair of coordinates. A gain and a loss in one column shade either side of zero.`,
		{
			...json(numbersInDisguise(), 'numbers'),
			paths: {
				'$.cities[].profit': { scale: 'diverge' },
				'$.cities[].visits': { scale: 'bar' }
			}
		},
		`## Strings that hold something else

A JSON web token opens into its header and claims, with when it expires. Base64 that holds JSON is decoded, a picture in base64 or a data address shows, and CSS, SQL and HTML are coloured as code.`,
		json(stringsWithContent(), 'strings'),
		`A webhook log stores each payload as a string of JSON. It opens in place, as the object it is.`,
		json(JSON_IN_A_STRING, 'json-in-strings'),
		`## A list of numbers is a series

Each stock's last thirty closing prices, as a list in one field. A list of numbers in a cell draws as a sparkline, where it ended beside it; hover it for every value.`,
		{
			...json(watchlist(), 'series'),
			columns: {
				price: { format: 'money', currency: 'EUR' },
				last30Days: { format: 'money', currency: 'EUR', label: 'Last 30 days' },
				change: { format: 'percent', scale: 'diverge' }
			}
		},
		`## Every column a different reading

A shareholder register as a spreadsheet exports it: short hashes, notes written in Markdown over several lines, an amount whose currency changes from row to row, yen without decimals, and a column of JSON.`,
		{ fence: 'csv', text: shareholderRegistryCsv(12), name: 'register' },
		`## Empty is three things

A CRM's customers, whose phone is empty in three ways: never asked (no field), cleared by support (\`null\`), left blank on a form (\`""\`). Each shows differently, and the Phone column's filter offers **Empty only** for each kind.`,
		json(customersWithPhones(), 'empty'),
		`## What you can't see

Two rows that look the same. In the second, the login ends in a character of no width, the site's second letter is a Cyrillic letter that looks like a Latin a, and the attachment's name turns its own direction, so it ends in \`.pdf\` on screen and in \`.exe\` in the data. Each is marked where it sits; hover the mark for the character. Copying the value copies what the data holds.`,
		json(LOOK_ALIKES, 'look-alikes')
	]);
	return {
		file: '00-getting-started/05-values-that-read-themselves',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		hints: page.hints,
		labels: {
			Holder: { cs: 'Akcionář', sk: 'Akcionár', uk: 'Акціонер' },
			Notes: { cs: 'Poznámky', sk: 'Poznámky', uk: 'Примітки' },
			Amount: { cs: 'Částka', sk: 'Suma', uk: 'Сума' },
			Currency: { cs: 'Měna', sk: 'Mena', uk: 'Валюта' },
			Metadata: { cs: 'Metadata', sk: 'Metadáta', uk: 'Метадані' },
			login: {
				cs: 'Přihlašovací jméno',
				sk: 'Prihlasovacie meno',
				uk: 'Логін'
			},
			site: { cs: 'Web', sk: 'Web', uk: 'Сайт' },
			attachment: { cs: 'Příloha', sk: 'Príloha', uk: 'Вкладення' }
		}
	};
}

/**
 * Generates a load test's results: the slowest 5% of response times, in milliseconds, for each
 * number of users at once and each size of request, with both scales beside the grid.
 */
function loadTest() {
	const r = random(97);
	const users = [10, 25, 50, 100, 200, 400];
	const payloadKb = [1, 10, 100, 1000];
	return {
		endpoint: 'POST /api/orders',
		users,
		payloadKb,
		p95Ms: users.map((u) =>
			payloadKb.map((kb) =>
				Math.round(40 + u * 0.6 + kb * 0.35 + (u * kb) / 900 + r.int(0, 15))
			)
		)
	};
}

/**
 * Generates the page of charts the Charts page leaves out: stacked bars, a pie, a treemap, lines over
 * time, spreads, quadrants, candlesticks and a heatmap, each a block with the hints that draw it.
 */
function moreChartsTutorial(): Example {
	const sold = sales(120);
	const money = (currency: string) => ({ format: 'money', currency });
	const page = markdownPage([
		`# More charts

The **Charts** page shows how a chart comes from a table: group it, pick what to add up, pick how to draw it. These are the other drawings, each a block with the hints that draw it. Every one of them is also a click away in the toolbar over a grouped table.

## Stacked bars

Sales by product, each bar split by the channel that sold it.`,
		{
			...json(sold, 'stacked'),
			hints: {
				groupBy: 'product',
				chart: 'bars',
				measure: 'revenue',
				split: 'channel'
			},
			columns: SALES_HINTS
		},
		`## A pie

Each channel's share of the revenue. Past a handful of slices the smallest join one slice, Other; a treemap shows every one.`,
		{
			...json(sold, 'pie'),
			hints: { groupBy: 'channel', chart: 'pie', measure: 'revenue' },
			columns: SALES_HINTS
		},
		`## A treemap

A month's cloud bill by service. Two dozen services, a few costing most of it, every one shown as a rectangle as large as its cost.`,
		{
			...json(cloudBill(), 'treemap'),
			hints: { groupBy: 'service', chart: 'treemap', measure: 'cost' },
			columns: {
				cost: { ...money('USD'), aggregate: 'sum' },
				sku: { label: 'SKU' }
			}
		},
		`## Lines over time

Daily visitors over months, a line per channel, where columns would be too thin to read.`,
		{
			...json(dailyTraffic(), 'lines'),
			hints: {
				groupBy: 'date',
				chart: 'line',
				measure: 'visitors',
				split: 'channel'
			},
			columns: {
				visitors: { aggregate: 'sum' },
				signups: { aggregate: 'sum' }
			}
		},
		`## How values spread

Delivery times per carrier: a box for the middle half, a line at the median, whiskers to the rest, the outliers as dots. Ranked by median, the fastest first.`,
		{
			...json(deliveries(200), 'spread'),
			hints: { groupBy: 'carrier', chart: 'spread', measure: 'hours' },
			columns: {
				hours: { label: 'Delivery time (h)', aggregate: 'avg' }
			}
		},
		`## Quadrants

Feature ideas scored on how useful and how cool each is: which to build now, which are chores, which are toys, which to drop.`,
		{
			...json(featureIdeas(), 'quadrants'),
			hints: {
				title: 'feature',
				scatter: {
					x: 'useful',
					y: 'cool',
					color: 'area',
					quadrants: ['Build now', 'Toys', 'Drop', 'Chores']
				}
			},
			columns: {
				useful: { label: 'Useful', decimals: 1 },
				cool: { label: 'Cool', decimals: 1 }
			}
		},
		`## A grid of numbers

A load test of one endpoint: the slowest 5% of response times, for each number of users at once and each size of request. A grid of numbers with a rising list beside it for its rows and another for its columns draws as a heatmap, the slowest darkest.`,
		json(loadTest(), 'heatmap'),
		`## Candlesticks

A stock's trading days: each day's first, highest, lowest and last price as one candle, the shares traded under them. Prices that open, peak, dip and close draw as candles by themselves.`,
		{
			...json(dailyCandles(), 'candles'),
			columns: Object.fromEntries(
				['open', 'high', 'low', 'close'].map((k) => [k, money('EUR')])
			)
		}
	]);
	return {
		file: '00-getting-started/06-more-charts',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		hints: page.hints,
		labels: {
			hours: {
				cs: 'Doba doručení (h)',
				sk: 'Doba doručenia (h)',
				uk: 'Час доставки (год)'
			},
			open: { cs: 'Otevírací', sk: 'Otváracia', uk: 'Відкриття' },
			high: { cs: 'Nejvyšší', sk: 'Najvyššia', uk: 'Максимум' },
			low: { cs: 'Nejnižší', sk: 'Najnižšia', uk: 'Мінімум' },
			close: { cs: 'Závěrečná', sk: 'Záverečná', uk: 'Закриття' },
			volume: { cs: 'Objem', sk: 'Objem', uk: 'Обсяг' }
		}
	};
}

const examples: Example[] = [
	// The first thing a visitor sees: the app explained by a document it lays out.
	welcome(),
	shapingATable(),
	chartsTutorial(),
	whatToolsGetWrong(),
	apiResponseTutorial(),
	valuesTutorial(),
	moreChartsTutorial(),
	{
		file: '01-tables/01-orders',
		data: orders(8).map((o, i) => ({
			...o,
			tags: [['gift', 'priority'], ['wholesale'], []][i % 3],
			shipping: {
				carrier: i % 2 ? 'DHL' : 'GLS',
				trackingUrl: `https://track.example.com/${o.id}`
			}
		}))
	},
	// Without the notes: a column of mostly empty lists, which only widened the table.
	{
		file: '01-tables/02-orders-with-nested-objects',
		data: nestedOrders(30).map((order) => {
			const shown: Partial<typeof order> = { ...order };
			delete shown.notes;
			return shown;
		})
	},
	// Columns that aren't in the file: `arbitrary-ui add-fields` writes them into a copy.
	{
		file: '01-tables/65-orders-with-added-columns',
		data: nestedOrders(30),
		hints: { $: { add: ['customer.name', 'lineItems[].total:sum'] } }
	},
	{
		file: '01-tables/03-orders-with-exchange-rates',
		data: orders(60).map((o) => ({
			...o,
			exchangeRate: (
				{
					EUR: 1,
					CZK: 0.0398,
					USD: 0.9213
				} as Record<string, number>
			)[o.currency]
		})),
		hints: {
			$: { pageSize: 15 },
			amount: { aggregate: 'sum', convert: { to: 'EUR', rate: 'exchangeRate' } }
		}
	},
	{
		file: '01-tables/04-orders-with-hints-and-css',
		data: orders(40),
		hints: {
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
			orderNumber: { label: 'Order' },
			items: { label: 'Qty' },
			amount: { decimals: 0 },
			createdAt: { label: 'Placed', format: 'date' },
			status: { tones: { refunded: 'warn', delivered: 'neutral' } }
		},
		// The hints' shorter headings in every language, over the shared labels' longer ones.
		labels: {
			orderNumber: {
				cs: 'Objednávka',
				sk: 'Objednávka',
				uk: 'Замовлення'
			},
			items: {
				cs: 'Ks',
				sk: 'Ks',
				uk: 'К-сть'
			},
			createdAt: {
				cs: 'Objednáno',
				sk: 'Objednané',
				uk: 'Замовлено'
			}
		},
		css: `.au-th {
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
.au-chip[data-value='cancelled'] {
	text-decoration: line-through;
}
`
	},
	{ file: '01-tables/06-large-table', data: orders(2000) },
	{ file: '01-tables/07-huge-table', data: orders(100_000) },
	{ file: '12-messy-data/08-problem-child', text: problemText },
	{
		// i18n bundle: en is complete, fr misses a few keys, de misses more and has one en lacks.
		file: '04-comparisons/14-translations',
		data: {
			en: {
				common: {
					save: 'Save',
					cancel: 'Cancel',
					delete: 'Delete',
					confirm: 'Are you sure?',
					loading: 'Loading…'
				},
				nav: {
					home: 'Home',
					orders: 'Orders',
					customers: 'Customers',
					settings: 'Settings'
				},
				orders: {
					title: 'Orders',
					empty: 'No orders yet',
					count: '{count, plural, one {# order} other {# orders}}',
					status: {
						pending: 'Pending',
						shipped: 'Shipped',
						delivered: 'Delivered'
					}
				},
				errors: {
					network: 'Check your connection and try again.',
					notFound: 'We couldn’t find that page.',
					forbidden: 'You don’t have access to this.'
				}
			},
			fr: {
				common: {
					save: 'Enregistrer',
					cancel: 'Annuler',
					delete: 'Supprimer',
					confirm: 'Êtes-vous sûr ?',
					loading: 'Chargement…'
				},
				nav: {
					home: 'Accueil',
					orders: 'Commandes',
					settings: 'Paramètres'
				},
				orders: {
					title: 'Commandes',
					count: '{count, plural, one {# commande} other {# commandes}}',
					status: {
						pending: 'En attente',
						shipped: 'Expédiée',
						delivered: 'Livrée'
					}
				},
				errors: {
					network: 'Vérifiez votre connexion et réessayez.',
					notFound: 'Page introuvable.'
				}
			},
			de: {
				common: {
					save: 'Speichern',
					cancel: 'Abbrechen',
					loading: 'Wird geladen…'
				},
				nav: {
					home: 'Start',
					orders: 'Bestellungen',
					customers: 'Kunden'
				},
				orders: {
					title: 'Bestellungen',
					status: { pending: 'Ausstehend', shipped: 'Versandt' },
					export: 'Exportieren'
				},
				errors: { network: 'Prüfe deine Verbindung und versuche es erneut.' }
			}
		}
	},
	{
		// Per-environment config: mostly shared, a few settings drift, one exists only in prod.
		file: '04-comparisons/15-environment-config',
		data: Object.fromEntries(
			(['dev', 'staging', 'prod'] as const).map((env) => {
				const prod = env === 'prod';
				return [
					env,
					{
						api: {
							baseUrl: `https://${env === 'prod' ? 'api' : `api.${env}`}.example.com`,
							timeoutMs: 10000,
							retries: env === 'dev' ? 0 : 3
						},
						database: {
							host: `db-${env}.internal`,
							port: 5432,
							poolSize: env === 'dev' ? 5 : 20,
							ssl: env !== 'dev'
						},
						cache: { ttlSeconds: 300, maxEntries: 10000 },
						logging: {
							level: LOG_LEVEL[env],
							json: true
						},
						features: {
							newCheckout: env !== 'prod',
							darkMode: true,
							betaReports: env === 'dev',
							exportCsv: true
						},
						email: {
							provider: 'postmark',
							from: 'noreply@example.com',
							...(prod ? { bcc: 'audit@example.com' } : {})
						},
						rateLimit: { perMinute: 600, burst: 50 }
					}
				];
			})
		)
	},
	{
		// Two exports of a table: rows matched by SKU, not position; changed cells, added and removed rows.
		file: '04-comparisons/48-price-list-changes',
		files: (() => {
			const { september, october } = priceLists();
			return {
				'price-list.2026-09.csv': september,
				'price-list.2026-10.csv': october,
				'labels.json': THING_NAME
			};
		})()
	},
	{
		// Two versions of one API: v2 adds an endpoint, a parameter in front, and changes a response.
		file: '04-comparisons/16-api-versions',
		files: Object.fromEntries(
			([1, 2] as const).map((v) => {
				const v2 = v === 2;
				const page = {
					name: 'page',
					in: 'query',
					schema: { type: 'integer', minimum: 1 }
				};
				const size = {
					name: 'pageSize',
					in: 'query',
					schema: { type: 'integer', maximum: 100 }
				};
				const status = {
					name: 'status',
					in: 'query',
					schema: { type: 'string' }
				};
				const tenant = {
					name: 'X-Tenant',
					in: 'header',
					required: true,
					schema: { type: 'string' }
				};
				const id = {
					name: 'id',
					in: 'path',
					required: true,
					schema: { type: 'string' }
				};
				const ref = (name: string) => ({
					$ref: `#/components/schemas/${name}`
				});
				const ok = (name: string) => ({
					description: 'OK',
					content: { 'application/json': { schema: ref(name) } }
				});
				// v2 moves money into an object with its currency.
				const money = v2 ? ref('Money') : { type: 'number' };
				const schemas = {
					Order: {
						type: 'object',
						required: ['id', 'status', 'total'],
						properties: {
							id: { type: 'string' },
							status: {
								type: 'string',
								enum: ['pending', 'paid', 'shipped', 'cancelled']
							},
							total: money,
							placedAt: { type: 'string', format: 'date-time' }
						}
					},
					...(v2
						? {
								OrderPage: {
									type: 'object',
									properties: {
										items: { type: 'array', items: ref('Order') },
										nextCursor: { type: ['string', 'null'] }
									}
								},
								Money: {
									type: 'object',
									required: ['amount', 'currency'],
									properties: {
										amount: { type: 'number' },
										currency: { type: 'string', pattern: '^[A-Z]{3}$' }
									}
								},
								Refund: {
									type: 'object',
									properties: {
										id: { type: 'string' },
										orderId: { type: 'string' },
										amount: ref('Money'),
										reason: { type: 'string' }
									}
								}
							}
						: {
								OrderList: {
									type: 'object',
									properties: {
										items: { type: 'array', items: ref('Order') },
										total: { type: 'integer' }
									}
								}
							})
				};
				return [
					`orders-api.v${v}.json`,
					{
						openapi: '3.1.0',
						info: { title: 'Orders API', version: `${v}.0.0` },
						servers: [{ url: `https://api.example.com/v${v}` }],
						paths: {
							'/orders': {
								get: {
									tags: ['Orders'],
									summary: 'List orders',
									parameters: v2
										? [tenant, page, size, status]
										: [page, size, status],
									responses: { 200: ok(v2 ? 'OrderPage' : 'OrderList') }
								},
								post: {
									tags: ['Orders'],
									summary: v2 ? 'Create an order' : 'Create order',
									parameters: v2 ? [tenant] : [],
									responses: {
										201: ok('Order'),
										...(v2 ? { 409: { description: 'Duplicate' } } : {})
									}
								}
							},
							'/orders/{id}': {
								get: {
									tags: ['Orders'],
									summary: 'Get an order',
									parameters: [id],
									responses: {
										200: ok('Order'),
										404: { description: 'Not found' }
									}
								}
							},
							...(v2
								? {
										'/orders/{id}/refunds': {
											post: {
												tags: ['Refunds'],
												summary: 'Refund an order',
												parameters: [id, tenant],
												responses: { 201: ok('Refund') }
											}
										}
									}
								: {})
						},
						components: { schemas }
					}
				];
			})
		)
	},
	{
		// Two files sharing field names, worded in three languages by their folder's labels.json.
		file: '04-comparisons/66-orders-and-invoices-in-three-languages',
		files: ordersAndInvoices()
	},
	{
		// One request made twice: the hints beside the responses leave out what always differs,
		// so only the changed delivery date counts.
		file: '04-comparisons/71-api-responses-with-comparison-rules',
		files: apiResponsesCompared()
	},
	{
		// .NET layering: the base file holds defaults, each environment overrides a few keys.
		file: '04-comparisons/17-appsettings',
		files: {
			'appsettings.json': {
				Logging: {
					LogLevel: {
						Default: 'Information',
						'Microsoft.AspNetCore': 'Warning'
					}
				},
				AllowedHosts: '*',
				ConnectionStrings: {
					Default: 'Server=localhost;Database=shop;User=shop'
				},
				Redis: { Configuration: 'localhost:6379', InstanceName: 'shop:' },
				Features: { NewCheckout: false, ExportCsv: true }
			},
			'appsettings.Development.json': {
				Logging: { LogLevel: { Default: 'Debug' } },
				Features: { NewCheckout: true }
			},
			'appsettings.Production.json': {
				Logging: { LogLevel: { Default: 'Warning' } },
				AllowedHosts: 'shop.example.com',
				ConnectionStrings: {
					Default: 'Server=db.internal;Database=shop;User=shop;Ssl=true'
				},
				Redis: { Configuration: 'redis.internal:6379' },
				Sentry: {
					Dsn: 'https://key@sentry.example.com/4',
					TracesSampleRate: 0.1
				}
			}
		}
	},
	{
		// Identity-provider exports: the same clients and roles, listed in a different order.
		file: '04-comparisons/18-keycloak-realms',
		files: Object.fromEntries(
			(['dev', 'prod'] as const).map((env) => {
				const prod = env === 'prod';
				const host = prod ? 'shop.example.com' : 'dev.shop.example.com';
				const clients = [
					{
						clientId: 'shop-web',
						publicClient: true,
						redirectUris: [
							`https://${host}/*`,
							...(prod ? [] : ['http://localhost:5173/*'])
						],
						webOrigins: [`https://${host}`]
					},
					{
						clientId: 'shop-api',
						publicClient: false,
						serviceAccountsEnabled: true,
						attributes: { 'access.token.lifespan': prod ? '300' : '3600' }
					},
					{ clientId: 'admin-cli', publicClient: true }
				];
				const roles = [
					'admin',
					'support',
					'customer',
					...(prod ? [] : ['tester'])
				].map((name) => ({
					name,
					composite: name === 'admin'
				}));
				return [
					`realm-export.${env}.json`,
					{
						realm: 'shop',
						enabled: true,
						sslRequired: prod ? 'all' : 'external',
						registrationAllowed: !prod,
						accessTokenLifespan: prod ? 300 : 3600,
						// Exports don't keep a stable order, which is what makes them hard to compare.
						clients: prod ? [clients[2], clients[0], clients[1]] : clients,
						roles: { realm: prod ? roles.reverse() : roles },
						smtpServer: prod
							? {
									host: 'smtp.example.com',
									port: '587',
									starttls: 'true'
								}
							: {}
					}
				];
			})
		)
	},
	// 120 columns, wider than any screen; two order IDs repeat.
	{ file: '01-tables/25-wide-export', data: wideExport() },
	// Terse keys and one-letter codes, named by the JSON Schema beside them (`name.schema.json`).
	{
		file: '01-tables/41-orders-with-schema',
		data: legacyOrders(),
		schema: LEGACY_ORDERS_SCHEMA
	},
	// The schema beside it written from the data (`arbitrary-ui infer-schema`): enums, formats and
	// required fields with what each rests on; its three mistakes stay outside it, flagged.
	{
		file: '01-tables/64-orders-with-inferred-schema',
		data: EXPORTED_ORDERS,
		schema: schemaFromData(EXPORTED_ORDERS).schema
	},
	// Schemas split as generated ones are: two exports' schemas refer to one shared file of types.
	{
		file: '01-tables/58-invoices-with-shared-schema',
		data: invoices(),
		schema: INVOICES_SCHEMA,
		schemaFiles: { 'common.schema.json': ACCOUNTING_COMMON_SCHEMA }
	},
	{
		file: '01-tables/59-credit-notes-with-shared-schema',
		data: creditNotes(),
		schema: CREDIT_NOTES_SCHEMA,
		schemaFiles: { 'common.schema.json': ACCOUNTING_COMMON_SCHEMA }
	},
	// An API response whose schema is one $ref into the API's definitions, kept OpenAPI's way.
	{
		file: '02-objects/60-api-response-with-components',
		data: shipmentPage(),
		schema: {
			$ref: 'shipping-api.schema.json#/components/schemas/ShipmentPage'
		},
		schemaFiles: { 'shipping-api.schema.json': SHIPPING_API_SCHEMA }
	},
	// Ratings out of 5 that all run high: the schema's minimum and maximum set where the shading runs.
	{
		file: '01-tables/61-seller-ratings-with-schema',
		data: sellerRatings(),
		schema: SELLER_RATINGS_SCHEMA,
		hints: { rating: { scale: 'shade' }, onTime: { scale: 'bar' } }
	},
	// A payment's method is a card, a bank transfer or PayPal, each with its own fields: tabs show which.
	{
		file: '01-tables/69-payments-by-method',
		data: paymentsByMethod(),
		schema: PAYMENTS_SCHEMA
	},
	// Each event type has its own fields; the sample event's tabs show without opening anything.
	{
		file: '02-objects/70-webhook-deliveries',
		data: webhookDeliveries(),
		schema: WEBHOOK_SCHEMA
	},
	// A field few rows have starts hidden; the columns button's tooltip names it.
	{ file: '01-tables/62-contacts-with-rare-fax', data: contacts() },
	// Three rows: every one is in sight, so the toolbar holds only the switch to cards or code.
	{
		file: '01-tables/97-on-call-rota',
		data: [
			{
				from: '2026-12-07',
				to: '2026-12-14',
				primary: 'Mira Novak',
				backup: 'Tom Reyes',
				phone: '+1 202 555 0101'
			},
			{
				from: '2026-12-14',
				to: '2026-12-21',
				primary: 'Tom Reyes',
				backup: 'Priya Shah',
				phone: '+1 202 555 0102'
			},
			{
				from: '2026-12-21',
				to: '2026-12-28',
				primary: 'Priya Shah',
				backup: 'Mira Novak',
				phone: '+1 202 555 0103'
			}
		]
	},
	// A spreadsheet export read natively: types per column, packed tags as chips, JSON cells opened.
	{
		file: '01-tables/42-csv-export',
		raw: { ext: 'csv', text: shopExportCsv() },
		// A spreadsheet's headings, capitalized, aren't the shared labels' field names.
		labels: {
			Order: {
				cs: 'Objednávka',
				sk: 'Objednávka',
				uk: 'Замовлення'
			},
			Placed: {
				cs: 'Objednáno',
				sk: 'Objednané',
				uk: 'Замовлено'
			},
			Customer: {
				cs: 'Zákazník',
				sk: 'Zákazník',
				uk: 'Клієнт'
			},
			Email: {
				cs: 'E-mail',
				sk: 'E-mail',
				uk: 'Ел. пошта'
			},
			Zip: {
				cs: 'PSČ',
				sk: 'PSČ',
				uk: 'Індекс'
			},
			Total: {
				cs: 'Celkem',
				sk: 'Spolu',
				uk: 'Разом'
			},
			Currency: {
				cs: 'Měna',
				sk: 'Mena',
				uk: 'Валюта'
			},
			Paid: {
				cs: 'Zaplaceno',
				sk: 'Zaplatené',
				uk: 'Оплачено'
			},
			Tags: {
				cs: 'Štítky',
				sk: 'Štítky',
				uk: 'Теги'
			},
			Metadata: {
				cs: 'Metadata',
				sk: 'Metadáta',
				uk: 'Метадані'
			}
		}
	},
	// A bank's CSV export: the account's details before the transactions read as a record of them,
	// the transactions a table under it.
	{
		file: '01-tables/96-bank-statement',
		raw: { ext: 'csv', text: bankStatementCsv() },
		labels: {
			account: {
				cs: 'Účet',
				sk: 'Účet',
				uk: 'Рахунок'
			},
			iban: {
				en: 'IBAN',
				cs: 'IBAN',
				sk: 'IBAN',
				uk: 'IBAN'
			},
			currency: {
				cs: 'Měna',
				sk: 'Mena',
				uk: 'Валюта'
			},
			openingBalance: {
				cs: 'Počáteční zůstatek',
				sk: 'Počiatočný zostatok',
				uk: 'Початковий залишок'
			},
			closingBalance: {
				cs: 'Konečný zůstatek',
				sk: 'Konečný zostatok',
				uk: 'Кінцевий залишок'
			},
			periodStart: {
				cs: 'Od',
				sk: 'Od',
				uk: 'З'
			},
			periodEnd: {
				cs: 'Do',
				sk: 'Do',
				uk: 'По'
			},
			rows: {
				en: 'Transactions',
				cs: 'Pohyby',
				sk: 'Pohyby',
				uk: 'Операції'
			},
			Date: {
				cs: 'Datum',
				sk: 'Dátum',
				uk: 'Дата'
			},
			Amount: {
				cs: 'Částka',
				sk: 'Suma',
				uk: 'Сума'
			},
			Counterparty: {
				cs: 'Protistrana',
				sk: 'Protistrana',
				uk: 'Контрагент'
			},
			Message: {
				cs: 'Zpráva',
				sk: 'Správa',
				uk: 'Повідомлення'
			},
			Type: {
				cs: 'Typ',
				sk: 'Typ',
				uk: 'Тип'
			}
		}
	},
	// Logs as they're written, one example per format: rows with levels, times and messages.
	{
		file: '10-logs/43-json-lines',
		raw: { ext: 'log', text: jsonLinesLog() }
	},
	{ file: '10-logs/44-access-log', raw: { ext: 'log', text: accessLog() } },
	{ file: '10-logs/45-syslog', raw: { ext: 'log', text: syslogLog() } },
	{ file: '10-logs/46-java-app', raw: { ext: 'log', text: javaLog() } },
	{ file: '10-logs/47-logfmt', raw: { ext: 'log', text: logfmtLog() } },
	// XML in the shapes it most often holds data: a feed, a report with attributes and nesting, a
	// flat list, a nested build file with comments.
	{ file: '11-xml/73-rss-feed', raw: { ext: 'xml', text: rssFeed() } },
	{ file: '11-xml/74-junit-report', raw: { ext: 'xml', text: junitReport() } },
	{ file: '11-xml/75-sitemap', raw: { ext: 'xml', text: sitemap() } },
	{ file: '11-xml/76-maven-pom', raw: { ext: 'xml', text: mavenPom() } },
	// Wider than the screen: the product columns and the total stay put while the months scroll past.
	{
		file: '01-tables/33-pinned-columns',
		data: monthlyUnits(),
		hints: {
			sku: { pinned: 'left' },
			name: { pinned: 'left' },
			total: { pinned: 'right' }
		},
		labels: THING_NAME
	},
	// Database exports that tag each value with its type: read as the values, so dates format,
	// totals sort as numbers and big integers stay exact.
	{ file: '07-database-exports/34-mongodb-export', data: mongoOrders() },
	{ file: '07-database-exports/35-dynamodb-scan', data: dynamoScan() },
	{
		file: '07-database-exports/36-firestore-documents',
		data: firestoreDocuments()
	},
	// Tables in tables ten levels deep: a company down to the lines a commit changed.
	{
		file: '02-objects/49-ten-levels-deep',
		data: deepNesting(),
		labels: {
			...THING_NAME,
			founded: {
				cs: 'Rok založení',
				sk: 'Rok založenia',
				uk: 'Рік заснування'
			},
			departments: {
				cs: 'Oddělení',
				sk: 'Oddelenia',
				uk: 'Відділи'
			},
			head: {
				cs: 'Vedoucí',
				sk: 'Vedúci',
				uk: 'Керівник'
			},
			headcount: {
				cs: 'Počet lidí',
				sk: 'Počet ľudí',
				uk: 'Працівників'
			},
			projects: {
				cs: 'Projekty',
				sk: 'Projekty',
				uk: 'Проєкти'
			},
			code: {
				cs: 'Kód',
				sk: 'Kód',
				uk: 'Код'
			},
			budget: {
				cs: 'Rozpočet',
				sk: 'Rozpočet',
				uk: 'Бюджет'
			},
			epics: {
				cs: 'Epiky',
				sk: 'Epiky',
				uk: 'Епіки'
			},
			owner: {
				cs: 'Vlastník',
				sk: 'Vlastník',
				uk: 'Відповідальний'
			},
			progress: {
				cs: 'Postup',
				sk: 'Postup',
				uk: 'Прогрес'
			},
			sprints: {
				cs: 'Sprinty',
				sk: 'Šprinty',
				uk: 'Спринти'
			},
			goal: {
				cs: 'Cíl',
				sk: 'Cieľ',
				uk: 'Мета'
			},
			tasks: {
				cs: 'Úkoly',
				sk: 'Úlohy',
				uk: 'Завдання'
			},
			key: {
				cs: 'Klíč',
				sk: 'Kľúč',
				uk: 'Ключ'
			},
			title: {
				cs: 'Název',
				sk: 'Názov',
				uk: 'Назва'
			},
			assignee: {
				cs: 'Řešitel',
				sk: 'Riešiteľ',
				uk: 'Виконавець'
			},
			points: {
				cs: 'Body',
				sk: 'Body',
				uk: 'Бали'
			},
			subtasks: {
				cs: 'Dílčí úkoly',
				sk: 'Podúlohy',
				uk: 'Підзавдання'
			},
			done: {
				cs: 'Hotovo',
				sk: 'Hotové',
				uk: 'Виконано'
			},
			commits: {
				cs: 'Commity',
				sk: 'Commity',
				uk: 'Коміти'
			},
			author: {
				cs: 'Autor',
				sk: 'Autor',
				uk: 'Автор'
			},
			committedAt: {
				cs: 'Čas commitu',
				sk: 'Čas commitu',
				uk: 'Час коміту'
			},
			message: {
				cs: 'Zpráva',
				sk: 'Správa',
				uk: 'Повідомлення'
			},
			files: {
				cs: 'Soubory',
				sk: 'Súbory',
				uk: 'Файли'
			},
			path: {
				cs: 'Cesta',
				sk: 'Cesta',
				uk: 'Шлях'
			},
			additions: {
				cs: 'Přidáno',
				sk: 'Pridané',
				uk: 'Додано'
			},
			deletions: {
				cs: 'Odebráno',
				sk: 'Odobrané',
				uk: 'Видалено'
			},
			// A diff's lines, not an order's.
			lines: {
				cs: 'Řádky',
				sk: 'Riadky',
				uk: 'Рядки'
			},
			line: {
				cs: 'Řádek',
				sk: 'Riadok',
				uk: 'Рядок'
			},
			op: {
				cs: 'Změna',
				sk: 'Zmena',
				uk: 'Зміна'
			},
			text: {
				cs: 'Text',
				sk: 'Text',
				uk: 'Текст'
			}
		}
	},
	// Networks in the JSON shapes graph tools write: drawn, coloured by group, placed where they say.
	{ file: '08-graphs/51-character-network', data: characterNetwork() },
	{ file: '08-graphs/52-volunteer-network', data: volunteerNetwork() },
	{ file: '08-graphs/53-metro-map', data: metroMap() },
	{ file: '08-graphs/54-research-network', data: researchNetwork() },
	// A table that is a network: flights between airports.
	{ file: '08-graphs/55-flights', data: flights() },
	{
		file: '02-objects/57-kubernetes-manifests',
		raw: { ext: 'yaml', text: KUBERNETES_MANIFESTS }
	},
	// The GraphQL response with only its products shown (`select`); other hints keep the
	// response's own paths.
	{
		file: '02-objects/68-one-part-of-a-response',
		data: graphqlShop(),
		hints: {
			$: { select: '$.data.search.nodes', heading: 'Products' },
			'$.data.search.nodes[].id': { hidden: true },
			'$.data.search.nodes[].__typename': { hidden: true }
		}
	},
	...messyData()
];

/** Writes a file formatted by the repo's Prettier config, so regenerating doesn't fight `npm run format`. */
async function write(path: string, text: string) {
	const options = await resolveConfig(path);
	writeFileSync(path, await format(text, { ...options, filepath: path }));
}

/** Holds the files markdown pages' blocks are made from; written whole each run, so a removed block leaves none behind. */
const BLOCKS = join(OUT, 'blocks');
rmSync(BLOCKS, { recursive: true, force: true });

/** Writes a page's blocks to `blocks/<page>/`: JSON and YAML formatted, other formats as built. */
async function writeBlocks(page: string, blocks: Record<string, BlockFile>) {
	const dir = join(BLOCKS, page);
	mkdirSync(dir, { recursive: true });
	for (const [name, block] of Object.entries(blocks)) {
		const path = join(dir, name);
		if (/\.(json|ya?ml)$/.test(name)) await write(path, block.text);
		else writeFileSync(path, block.text);
		if (block.hints)
			await write(
				join(dir, name.replace(/\.[^.]+$/, '.hints.json')),
				formatHints(block.hints)
			);
	}
}

for (const e of examples) {
	const base = join(OUT, e.file);
	if (e.blocks) await writeBlocks(basename(e.file), e.blocks);
	if (e.files) {
		mkdirSync(base, { recursive: true });
		for (const [name, data] of Object.entries(e.files))
			// Text (a CSV) as built; Prettier has no formatter for it.
			if (typeof data === 'string') writeFileSync(join(base, name), data);
			else if (name.endsWith('.hints.json'))
				await write(join(base, name), formatHints(data as Hints));
			else await write(join(base, name), JSON.stringify(data));
		console.log(`wrote ${e.file}/`);
		continue;
	}
	mkdirSync(dirname(base), { recursive: true });
	// Huge files skip formatting: indentation would add megabytes for nothing.
	if (HUGE.includes(`${e.file}.json`))
		writeFileSync(`${base}.json`, JSON.stringify(e.data));
	// Markdown formatted as `npm run format` would; Prettier has no CSV formatter: written as built.
	else if (e.raw?.ext === 'md') await write(`${base}.md`, e.raw.text);
	else if (e.raw) writeFileSync(`${base}.${e.raw.ext}`, e.raw.text);
	else await write(`${base}.json`, e.text ?? JSON.stringify(e.data));
	if (e.hints) await write(`${base}.hints.json`, formatHints(e.hints as Hints));
	if (e.labels) await write(`${base}.labels.json`, JSON.stringify(e.labels));
	if (e.css) await write(`${base}.css`, e.css);
	if (e.schema) await write(`${base}.schema.json`, JSON.stringify(e.schema));
	for (const [name, s] of Object.entries(e.schemaFiles ?? {}))
		await write(join(dirname(base), name), JSON.stringify(s));
	console.log(`wrote ${e.file}`);
}

// A plugin's examples, by its own generator.
for (const pkg of readdirSync(join(import.meta.dirname, '..', 'packages'))) {
	const script = join(
		import.meta.dirname,
		'..',
		'packages',
		pkg,
		'scripts',
		'generate-examples.ts'
	);
	if (existsSync(script))
		execFileSync(process.execPath, [script], { stdio: 'inherit' });
}

/**
 * Generates damaged data: values and files that aren't valid as they arrive (cut short, wrapped,
 * framed, commented, repeated, garbled) and still read. Each is the defect as a real tool
 * leaves it, on made-up data.
 */
function messyData(): Example[] {
	const dir = '12-messy-data';
	return [
		{ file: `${dir}/79-cut-short-query-results`, data: cutShortQueryResults() },
		{ file: `${dir}/80-base64-from-a-database`, data: base64FromADatabase() },
		{
			file: `${dir}/81-images-damaged-in-export`,
			data: imagesDamagedInExport()
		},
		{
			file: `${dir}/82-guarded-api-response`,
			raw: { ext: 'json', text: guardedApiResponse() }
		},
		{
			file: `${dir}/83-chunked-response-body`,
			raw: { ext: 'json', text: chunkedResponseBody() }
		},
		{
			file: `${dir}/84-config-with-comments`,
			raw: { ext: 'json', text: configWithComments() }
		},
		{
			file: `${dir}/85-repeated-keys`,
			raw: { ext: 'yaml', text: repeatedKeysYaml() }
		},
		{
			file: `${dir}/86-csv-with-gaps`,
			raw: { ext: 'csv', text: csvWithGaps() }
		},
		{
			file: `${dir}/87-log-with-stray-lines`,
			raw: { ext: 'log', text: logWithStrayLines() }
		}
	];
}

/** Generates what support learned about a ticket, the kind of list a database keeps as one JSON column. */
function ticketFacts(ticket: number): Record<string, unknown>[] {
	const facts: [string, string, string, Record<string, unknown>?][] = [
		[
			'customer',
			'request',
			'The customer asks for printed assembly instructions, as none were in the parcel.',
			{ quote: 'There was no manual in the box at all' }
		],
		[
			'operator',
			'information',
			'Order #40213 totals 1,274.50 EUR, is paid by card, and includes two backordered lamps.',
			{ amount: 1274.5, currency: 'EUR' }
		],
		[
			'carrier',
			'delivery',
			'The second parcel left the warehouse on Monday and should arrive within three working days.',
			{ trackingNumber: `TRK${ticket}0048` }
		],
		[
			'customer',
			'complaint',
			'One lamp shade arrived cracked; the customer sent two photos and wants a replacement, not a refund.',
			{ photos: 2 }
		],
		[
			'operator',
			'promise',
			'A replacement shade ships with the backordered lamps, at no cost to the customer.',
			{ deadline: '2026-11-28' }
		]
	];
	return facts.map(([by, type, fact, extra], i) => ({
		at: `2026-11-${String(10 + i * 3).padStart(2, '0')}T${String(8 + i).padStart(2, '0')}:15:00Z`,
		by,
		type,
		fact,
		...extra
	}));
}

/** Encodes base64 as PostgreSQL's encode(), MySQL's TO_BASE64() and GNU base64 write it: 76 a line. */
function base64Lines(text: string, width = 76): string {
	return Buffer.from(text)
		.toString('base64')
		.match(new RegExp(`.{1,${width}}`, 'g'))!
		.join('\n');
}

/**
 * Generates rows a query tool returned: `left(Facts, n)` cut the JSON where it was told to, and the
 * tool clipped the base64 cell to its first 200 characters, its line breaks drawn as ⏎.
 */
function cutShortQueryResults() {
	// Lists where each row's cut falls: inside a string, inside a number, between two facts.
	const cuts: [number, (json: string) => number][] = [
		[946, (j) => j.indexOf('no manual') + 'no man'.length],
		[926, (j) => j.indexOf('1274.5') + '127'.length],
		[1766, (j) => j.indexOf('},{"at":"2026-11-16') + 2]
	];
	return cuts.map(([id, at]) => {
		const json = JSON.stringify(ticketFacts(id));
		return {
			id,
			factCount: ticketFacts(id).length,
			sample: json.slice(0, at(json)),
			sampleBase64: `${base64Lines(json).slice(0, 200).replaceAll('\n', '⏎')}…`
		};
	});
}

/** Generates settings a database export wrote as base64 in lines, and one a tool clipped too short to close. */
function base64FromADatabase() {
	const settings = (theme: string, pageSize: number) =>
		JSON.stringify({
			theme,
			pageSize,
			notifications: { email: true, sms: false }
		});
	return [
		{
			user: 'ana.horvat',
			exportedBy: "PostgreSQL encode(settings, 'base64')",
			settings: base64Lines(settings('dark', 50))
		},
		{
			user: 'marek.novak',
			exportedBy: 'openssl base64 (64 a line, Windows line ends)',
			settings: base64Lines(settings('light', 25), 64).replaceAll('\n', '\r\n')
		},
		{
			user: 'jana.kral',
			exportedBy: 'a query tool that clips long cells',
			settings: `${Buffer.from(settings('system', 100)).toString('base64').slice(0, 36)}…`
		}
	];
}

/** Generates one small PNG, as three exports wrote its bytes into text. */
function imagesDamagedInExport() {
	// Holds a 2×2 red PNG.
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DwHwyBNAMDAwMAQ+ID/TbTWNsAAAAASUVORK5CYII=',
		'base64'
	);
	return [
		{
			product: 'Desk lamp',
			exportedAs: 'PostgreSQL bytea, hex',
			thumbnail: `\\x${png.toString('hex')}`
		},
		{
			product: 'Floor lamp',
			exportedAs: 'one character per byte (Latin-1)',
			thumbnail: png.toString('latin1')
		},
		{
			product: 'Lamp shade',
			exportedAs:
				'bytes read as UTF-8 text, which loses every byte that is not',
			thumbnail: png.toString('utf8')
		}
	];
}

/** Generates a response with the prefix some APIs put first so a script tag can't run it as JavaScript. */
function guardedApiResponse() {
	const body = {
		orders: [
			{
				id: 40213,
				status: 'shipped',
				total: 1274.5,
				currency: 'EUR'
			},
			{
				id: 40214,
				status: 'pending',
				total: 89.9,
				currency: 'EUR'
			}
		],
		nextPage: null
	};
	return `)]}'\n${JSON.stringify(body, null, 2)}\n`;
}

/** Generates a response body saved from the wire with its HTTP chunk sizes still in it. */
function chunkedResponseBody() {
	const json = JSON.stringify(
		{
			shipments: [
				{
					id: 'SHP-7781',
					carrier: 'DHL',
					parcels: 2,
					delivered: false
				},
				{
					id: 'SHP-7782',
					carrier: 'GLS',
					parcels: 1,
					delivered: true
				}
			]
		},
		null,
		2
	);
	const cut =
		json.indexOf('{ "id": "SHP-7782"') > 0 ? json.indexOf('"SHP-7782"') : 60;
	const chunks = [json.slice(0, cut), json.slice(cut)];
	return `${chunks
		.map((c) => `${Buffer.byteLength(c).toString(16)}\r\n${c}\r\n`)
		.join('')}0\r\n\r\n`;
}

/** Generates a config file with comments and trailing commas, as editors and many tools allow (JSONC). */
function configWithComments() {
	return `{
	// Where the shop's API lives; staging until the launch.
	"apiUrl": "https://staging.example.com/v2",
	"timeoutSeconds": 30,
	/* Retries back off: 1 s, 2 s, 4 s. */
	"retry": {
		"attempts": 3,
		"backoffSeconds": [1, 2, 4],
	},
	"features": {
		"newCheckout": true, // on for everyone since November
		"giftCards": false,
	},
}
`;
}

/** Generates a YAML config where a key is written twice, which most YAML parsers refuse. */
function repeatedKeysYaml() {
	return `service: order-sync
schedule: "*/15 * * * *"
timeoutSeconds: 30
database:
  host: db.internal
  port: 5432
  port: 6432
notify:
  email: ops@example.com
timeoutSeconds: 120
`;
}

/** Generates a spreadsheet export: a byte-order mark, a blank and a repeated header, a blank line. */
function csvWithGaps() {
	return `\uFEFFOrder,Customer,,Total,Total,Status
40213,Ana Horvat,gift,1274.50,EUR,shipped
40214,Marek Novák,,89.90,EUR,pending

40215,Jana Král,,312.00,EUR,refunded
40216,Tomáš Beneš,urgent,45.00,EUR,cancelled
`;
}

/** Generates JSON lines with what else a process prints between them: a banner, a stack trace. */
function logWithStrayLines() {
	const line = (time: string, level: string, msg: string, extra = {}) =>
		JSON.stringify({
			time,
			level,
			msg,
			...extra
		});
	return [
		'=== order-sync 4.2.1 starting ===',
		line('2026-11-16T08:00:00Z', 'info', 'Connected to the database', {
			host: 'db.internal'
		}),
		line('2026-11-16T08:00:02Z', 'info', 'Synced orders', { count: 42 }),
		line('2026-11-16T08:15:01Z', 'error', 'Sync failed', { order: 40215 }),
		'Error: connect ETIMEDOUT 10.0.0.12:5432',
		'    at TCPConnectWrap.afterConnect [as oncomplete] (node:net:1595:16)',
		line('2026-11-16T08:15:31Z', 'warn', 'Retrying', { attempt: 2 }),
		line('2026-11-16T08:15:33Z', 'info', 'Synced orders', { count: 3 }),
		''
	].join('\n');
}
