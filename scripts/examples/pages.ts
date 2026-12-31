// The Getting started pages: markdown that explains the app on blocks of data.
import { csv } from '../lib/text-formats.ts';
import { type Example } from './example.ts';
import {
	cloudBill,
	contacts,
	customersWithPhones,
	dynamoScan,
	mongoOrders,
	firestoreDocuments,
	javaLog,
	logfmtLog,
	mavenPom,
	sitemap,
	syslogLog,
	dailyCandles,
	dailyTraffic,
	deliveries,
	DOTNET_REFERENCES,
	featureIdeas,
	flats,
	graphqlShop,
	JSON_IN_A_STRING,
	KEYED_RECORDS,
	loadTest,
	LOOK_ALIKES,
	nestedOrders,
	numbersInDisguise,
	orders,
	pageStructuredData,
	PAGINATED_RESPONSE,
	ROWS_WITH_HEADER,
	sales,
	SALES_OPTIONS,
	SCHEMA_REFS,
	shareholderRegistryCsv,
	SPREADSHEET_TRAPS,
	stringsWithContent,
	USER_PROFILE,
	watchlist
} from './data.ts';
import { json, type MarkdownBlock, markdownPage } from './markdown-page.ts';

/**
 * Generates the welcome page: a markdown file that explains the app in its text and shows it
 * on the data in its code blocks, each drawn as a file of it would be. The aui file draws
 * the chart and formats its revenue.
 */
export function welcome(): Example {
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

Give it any data, and Arbitrary UI makes the interface nobody built for it: tables, charts, formatted numbers and dates. Export it as one page, and anyone can open it. Nothing to set up, no code to write.

This page is a file too: a markdown file, its text written as text and its data in code blocks, each drawn as the file it holds would be.

## What's on the screen

- **The page in the middle is the Preview.** **Structure**, beside **Preview** at the top, switches it to the shape of the data: every field, what kind of value it holds and where it sits.
- **The rail of icons on the left** opens a panel beside the page:
  - **Files** (Alt+1): your files, and these examples.
  - **Editor** (Alt+2): the text. Its **Data** tab holds the data itself. The tab named after the aui file (\`welcome.aui.json\` here) holds its options, and **CSS** and **Schema** the other files that shape it.
  - **Outline** (Alt+3): this page's headings, or a data file's fields as written.
- **Export**, at the top, saves what you see as one page that opens in any browser.

## What it reads

- **Data**: JSON (JSONC, JSON5, GeoJSON, HAR and Jupyter notebooks too), YAML, TOML, XML (RSS, Atom, RESX and XLIFF too).
- **Tables**: CSV, TSV, Excel workbooks, Parquet.
- **Logs**: JSON Lines (NDJSON, CLEF), logfmt, web server access logs, syslog.
- **Test results**: JUnit, TRX, JTL, CTRF, and the JSON of Jest and Vitest.
- **Markdown**: its tables become tables, and a code block of data shows as that data, as on this page.
- **Media**: images, audio with its LRC lyrics, video.
- **Documents**: PDF.

## Your data stays with you

There is no server. Files you open are read and saved by your browser, on your own disk. Nothing is uploaded, and the page's Content Security Policy blocks it from posting your data to any other site.

## Getting started

- **Paste or type data** in the Editor's **Data** tab (Alt+2). The page follows as you type.
- **Open files** from **Files** (Alt+1). Any browser shows them; in Chrome or Edge on a computer they stay listed between visits, a whole folder opens too, and Ctrl+S saves your edits back to the file.
- **Pick several files together**, or drop them on the page. They are compared side by side, differences marked.
- **Arrange it** with clicks: sort, hide or move columns, group, draw a chart. **Save view** keeps the layout in the aui file beside the data, \`name.aui.json\`, so it opens that way next time; one setting saves every change as you make it. The Editor's tab named after that file shows it, to read or write by hand.
- **Install it**: the install button in the address bar of Chrome or Edge, Add to Home Screen on Android, Share › Add to Home Screen on an iPhone. It gets its own window or icon. Offline, the app works either way, after your first visit.

## Values read by their names

The block below is one order as an online shop might store it, every value a plain string or number. Nobody said what any of them is. The page reads it from the names: \`placedAt\` is a date, \`total\` an amount in the \`currency\` beside it, \`deliveryTime\` a duration, \`brandColor\` a color, \`tags\` a few labels.`,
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
		`Say it once and it stays said. The same jobs again, with three options for what the data leaves out: the durations are seconds, the times were written in Prague, the percentages are fractions of one.`,
		{
			...json(jobs),
			name: 'jobs-with-units',
			columns: {
				duration: { sourceUnit: 's' },
				startedAt: { sourceZone: 'Europe/Prague' },
				cpuPercent: { sourceUnit: 'fraction' }
			}
		},
		`Options like these, for what the data can't say, are the ones written by hand; the Editor's tab named after this page's aui file shows them (Alt+2).

## Tables

A list of objects that share their fields is a table. Click a heading to sort, click it again to reverse. Right-click one for its menu: filter, group, totals, color scales, pinning. The magnifier above the table searches every column.`,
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

- Pick an example in **Files** (Alt+1): each shows what the page makes of a different shape of data.
- Open a file of your own and arrange it: what you save opens the same way next time.
- Open the **Editor** (Alt+2) and edit this page's text: the page follows.`
	]);
	return {
		file: 'getting-started/welcome',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions
	};
}

/**
 * Generates the page on charts: the same sales grouped as bars by region and as columns over
 * time, flats as a scatter, then what draws from a column's menu and what an agent reads.
 */
export function chartsTutorial(): Example {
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

There is no chart editor here. A chart is a table grouped by one of its columns: pick what to group by, what to add up, how to draw it. All of it from the table's own menus and the toolbar over it, and **Save view** keeps it.

## A total per group

Sixty sales from a year and a half, as a spreadsheet would copy them. Grouped by region, the revenue added up and drawn as bars, each bar stacked by sales channel.`,
		{
			...salesCsv,
			name: 'by-region',
			auiOptions: {
				groupBy: 'region',
				chart: 'bar',
				measure: 'revenue',
				split: 'channel'
			}
		},
		`To get here from the plain table: right-click the Region heading, **Group by**. The toolbar over the chart then picks what each bar adds up (**∑ Revenue**), how it is drawn (the chart drop-down: **Bar**, **Column**, **Pie**, **Box plot**) and what stacks it (**by channel**). **Pie** shows each region's share; **Box plot** draws how the single sales in each region spread out, the typical one and the outliers. Under the chart, each region opens to its rows.

## Over time

The same sales grouped by their date. A date column groups by a stretch of time, picked to give a handful to a few dozen groups; here by quarter, the units sold drawn as columns in time order and stacked by channel.`,
		{
			...salesCsv,
			name: 'by-quarter',
			auiOptions: {
				groupBy: 'date',
				period: 'quarter',
				chart: 'column',
				measure: 'units',
				split: 'channel'
			}
		},
		`The toolbar switches the stretch (**By quarter**: by day, week, month, year) and draws a **Line** instead of **Column**s, where daily figures would make columns too thin to read.

## One number against another

Eighty flats for sale in four cities. Does the price follow the floor area, and does it the same way everywhere? A scatter puts every flat at its area and price, colored by city, with how closely the two move together.`,
		{
			...flatsCsv,
			name: 'flats',
			auiOptions: {
				scatter: {
					x: 'area',
					y: 'price',
					color: 'city'
				}
			}
		},
		`To draw one yourself: the table's **Chart** button, then the scatter it offers, on the table's first two number columns. The drop-downs beside the chart's title pick the column across and the one up, and the last one a column to color by (City). A column's filter has **Chart** too, with that column against each other number column.

## From a column's menu

- **Histogram**: how a number column's values spread, in bands.
- **Color**: **Shade** behind each number, a **Bar** for its size, or **± around 0** for a change, one color below zero and another above.
- **Total**: a sum, an average, a count or the largest, in the footer row.`
	]);
	return {
		file: 'getting-started/charts',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions,
		labels: {
			area: { cs: 'Plocha (m²)', sk: 'Plocha (m²)', uk: 'Площа (м²)' }
		}
	};
}

/**
 * Generates the page on what spreadsheets do to a CSV they open: the values of SPREADSHEET_TRAPS a
 * table per kind of damage, narrow enough to read, each with what Excel does to them.
 */
export function whatToolsGetWrong(): Example {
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
		`# CSV values spreadsheets damage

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
		),
		`## Words for no value

Programs write a missing value as a word: R writes NA, SQL Server Management Studio NULL, MySQL \\N, Excel #N/A. Here one such word among numbers or dates is a missing value, and the column still reads as numbers or dates. A column of text keeps the word as written: Namibia's country code is NA.`,
		{
			fence: 'csv',
			name: 'words-for-no-value',
			text: csv([
				['Country', 'Code', 'Population (millions)', 'Last census'],
				['Namibia', 'NA', '3.0', '2023-09-24'],
				['Norway', 'NO', '5.5', 'NA'],
				['Nepal', 'NP', 'NA', '2021-11-25'],
				['Niger', 'NE', '27.2', '2012-12-01']
			])
		},
		`The words are a setting: **Settings**, **Words for no value**. Add the ones your files use (a dash, \`n.a.\`) and take out any your data means as itself.`
	]);
	return {
		file: 'messy-data/csv-values-spreadsheets-damage',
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
			},
			Country: { cs: 'Země', sk: 'Krajina', uk: 'Країна' },
			Code: { cs: 'Kód', sk: 'Kód', uk: 'Код' },
			'Population (millions)': {
				cs: 'Obyvatel (miliony)',
				sk: 'Obyvateľov (milióny)',
				uk: 'Населення (мільйони)'
			},
			'Last census': {
				cs: 'Poslední sčítání',
				sk: 'Posledné sčítanie',
				uk: 'Останній перепис'
			}
		}
	};
}

/**
 * Generates the page on shaping a table: orders with their customer and lines nested inside,
 * first as they come, then with the order number pinned, the customer's name and e-mail and
 * the lines' total added as columns, and the e-mail masked; then what each export keeps.
 */
export function shapingATable(): Example {
	const nested = nestedOrders(8);
	const page = markdownPage([
		`# Shaping a table

This data represents an online shop's export, eight orders. Each carries its customer, its lines and its payment as objects inside it, the way an API or a document database returns them. Most tools either show that as text or flatten it into dozens of columns. Here it is a table whose nested parts open where they are.

## As it comes

Click a customer or a list of lines to open it in place. What you'd look for first, who ordered and how much, is one click deep in every row.`,
		json(nested, 'as-it-comes'),
		`## Arranged

The same orders, arranged with a few clicks.

- **The order number is pinned**: right-click its heading, **Pin left**. It stays at the edge while the table scrolls sideways.
- **The customer's name and e-mail are columns**: right-click the Customer heading and pick them under **Show as columns**. They sit beside the customer, marked as pulled up; the customer still opens whole.
- **The order's subtotal is a column**, Subtotal, worked out by the formula \`sum(lineItems[].total)\`: the lines' totals added up, marked as calculated. Under the Line Items heading's **New column**, **∑ Total** adds the same. Nothing in the file holds that number.
- **The e-mail is masked**: the one step that is an option written by hand, \`"mask": "ends"\` on \`customer.email\`. It shows only its end, and so does everything made from this page: search, copies, exports.

Your changes to the layout or formatting are saved to an aui file beside your data. Nothing changes in the source file, but when you come back, it shows the way you left it.`,
		{
			...json(nested),
			name: 'arranged',
			auiOptions: {
				columns: ['...', 'customer.name', 'customer.email'],
				compute: { Subtotal: 'sum(lineItems[].total)' }
			},
			columns: {
				orderNumber: { pinned: 'start' },
				'customer.email': { mask: 'ends' }
			}
		},
		`## Taking it along

**Export**, at the top right, takes it out of the app in the shape you see:

- **Interactive page** (\`.html\`): the file as you see it, with the layout you chose, the extra columns, for someone without the app. It opens offline; the masked e-mail field is masked inside the export too. It holds the data and remains fully interactive for whoever opens it next.
- **PDF**: the page as it shows, to print out or send as an attachment. Data not visible on the screen and any interactivity is lost.
- **The data with the added columns**: a copy of the file where all the computed fields are saved as if they were real fields. Good for a spreadsheet or a database import that would have problems with the nested form. In the file's own format, masks included.
- **Data and settings, zipped**: the data with its aui file, CSS and schema, for someone who will open it here and keep arranging.`
	]);
	return {
		file: 'getting-started/shaping-a-table',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions
	};
}

/**
 * Generates the page on formulas: the orders of Shaping a table with columns worked out from
 * their fields, one block per kind of formula (numbers and money, lists, dates, text), and how
 * the formula row points out a mistake.
 */
export function formulasTutorial(): Example {
	const nested = nestedOrders(8);
	// A block of the orders showing a few of their columns, then each computed one.
	const block = (
		name: string,
		columns: string[],
		compute: Record<string, string>
	): MarkdownBlock => ({
		...json(nested),
		name,
		auiOptions: { columns: [...columns, ...Object.keys(compute)], compute }
	});
	const page = markdownPage([
		`# Columns from formulas

The orders from **Shaping a table** again. The columns after the first few in each table are worked out by a formula from the item's fields. Nothing in the file holds these values. Click the mark before a computed column's name: its formula opens in a row under the column names. Change it, and the column follows as you type.

To add your own, right-click a column heading and open **New column**. It lists formulas to start from for what that column holds: a text's first word, a number rounded, a date's month. **Formulas** in the table's toolbar, or **Add a column with a formula…** in its **…** menu, starts from nothing. **Save view** writes them to the aui file as \`compute\`.

## Numbers and money

A formula reads a field by its name and works with it as a spreadsheet cell would. An amount beside its currency stays money, so the tax keeps its € or $. A formula can read the columns worked out before it: **VAT** reads **Subtotal**.`,
		block('money', ['orderNumber', 'customer.name', 'payment.amount'], {
			Subtotal: 'sum(lineItems[].total)',
			VAT: 'round(Subtotal * 0.21, 2)',
			'Above 500': 'payment.amount > 500'
		}),
		`## Lists inside each item

\`[]\` marks a list. \`sum(lineItems[].total)\` adds up every line's total, and a condition inside the brackets keeps only the lines it is true for: \`lineItems[quantity > 1]\`. \`count\`, \`avg\`, \`min\`, \`max\`, \`first\`, \`last\` and \`join\` work the same way.`,
		block('lists', ['orderNumber', 'lineItems'], {
			Lines: 'count(lineItems[])',
			'Lines of several': 'count(lineItems[quantity > 1])',
			SKUs: 'join(lineItems[].sku, " + ")'
		}),
		`## Dates and durations

Dates subtract to a duration, and a duration compares with one written as \`3d\`, \`12h\` or \`30m\`. \`since(placedAt)\` is the time since the order before it, in time order. \`month()\`, \`year()\` and \`weekday()\` take a date apart.`,
		block('dates', ['orderNumber', 'placedAt', 'status'], {
			'Since previous order': 'since(placedAt)',
			'Last update after': 'max(history[].at) - placedAt',
			Slow: '`Last update after` > 3d',
			Month: 'placedAt.month()'
		}),
		`## Text

A function goes before its first value or after it: \`split(customer.name, " ")\` is \`customer.name.split(" ")\`. \`+\` joins texts. Names with spaces go in backticks, as \`\` \`Last update after\` \`\` above.`,
		block('text', ['orderNumber', 'customer.name'], {
			'First name': 'customer.name.split(" ").first()',
			'Ships to': 'customer.address.city + ", " + customer.address.country',
			Tier: 'upper(customer.tier)'
		}),
		`## When a formula is wrong

Type \`lineItems.total\` into a formula row. Before it runs, a note says that \`lineItems\` is a list and offers \`lineItems[].total\` instead. A formula that still fails for some items marks its column, and a chip above the table says what failed and for how many items.

The same formulas work from a terminal: \`arbitrary-ui expr orders.json "sum(lineItems[].total)"\` tries one out, and \`--compute\` adds it to any command.`
	]);
	return {
		file: 'getting-started/formulas',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions
	};
}

/**
 * Generates the page on API responses: the shapes APIs send data in, each a block as the API
 * returns it, and what the page makes of it.
 */
export function apiResponseTutorial(): Example {
	const page = markdownPage([
		`# Reading an API response

What an API sends back is rarely the table you want. The rows sit inside an envelope, objects refer to each other, and each tool writes its own wrappers. Each block below is a response as an API returns it, shown the way the page reads it: paste one of your own and it reads the same.

## Rows inside an envelope

A list endpoint that pages its results: the paging details first, the files under \`items\`. The envelope's fields show above the rows, the rows as a table. Sizes read as sizes and times as times, from the field names.`,
		json(PAGINATED_RESPONSE, 'envelope'),
		`## Records keyed by their ID

Some APIs send an object instead of a list, each record under its own key: here a language and country code. Records that share their fields are a table all the same, the key its first column.`,
		json(KEYED_RECORDS, 'keyed'),
		`## Rows as arrays

A report API may send each row as an array, the first one naming the columns. The first row becomes the headings.`,
		json(ROWS_WITH_HEADER, 'arrays'),
		`## GraphQL

A GraphQL response wraps every list in a connection, \`edges\` of \`node\`s, and names each object's type in \`__typename\`. The page unwraps the connections into plain lists and reads \`MoneyV2\` prices as money. The **Showing one part of a response** example shows only the products, picked out with a \`select\` option. There, the path above the products, \`$ › data › search › nodes\`, widens the view a step at a time, and **Show only this**, in the menu of a list or object, narrows it again.`,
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
		file: 'api-responses/reading-an-api-response',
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

/** Lists a server's clients, by addresses kept for documentation (RFC 5737, RFC 3849). */
const CLIENTS_CSV = `client,requests,blocked
203.0.113.10,1284,false
2001:db8::a,310,false
198.51.100.0/24,9120,true
203.0.113.9,87,false
::ffff:192.0.2.1,12,false
2001:db8::9,45,false
192.0.2.144,2051,false
2001:db8:bad::/48,770,true
`;

/**
 * Generates the page on values: what the page reads out of plain strings and numbers (dates,
 * sizes, links, tokens, embedded JSON, series), and what it marks (empty values, hidden characters).
 */
export function valuesTutorial(): Example {
	const page = markdownPage([
		`# How values show

Data rarely says what its values are. A number may be a date, a size or a price; a string may hold JSON, a token or an image. The page reads each value from its field's name and its form, and shows it as what it is. Each block below is data as it comes; hover a value for what the data holds.

## A record

One user's profile. The avatar shows, the home page and e-mail are links, the address opens on a map, \`lastLoginAt\` is a moment though it is a plain number, and the color is a swatch.`,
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

A JSON web token opens into its header and claims, with when it expires. Base64 that holds JSON is decoded, an image in base64 or a data address shows, and CSS, SQL and HTML are colored as code.`,
		json(stringsWithContent(), 'strings'),
		`A webhook log stores each payload as a string of JSON. It opens in place, as the object it is.`,
		json(JSON_IN_A_STRING, 'json-in-strings'),
		`## A list of numbers is a series

Each stock's last thirty closing prices, as a list in one field. With \`"view": "sparkline"\` (or **Show as sparkline** in the column menu), a list of numbers draws as a sparkline with where it ended beside it; hover it for every value.`,
		{
			...json(watchlist(), 'series'),
			columns: {
				price: { format: 'money', currency: 'EUR' },
				last30Days: {
					format: 'money',
					currency: 'EUR',
					label: 'Last 30 days',
					view: 'sparkline'
				},
				change: { format: 'percent', scale: 'diverge' }
			}
		},
		`## Every column a different reading

A shareholder register as a spreadsheet exports it: short hashes, notes written in Markdown over several lines, an amount whose currency changes from row to row, yen without decimals, and a column of JSON.`,
		{ fence: 'csv', text: shareholderRegistryCsv(12), name: 'register' },
		`## IP addresses

The clients of a server, IPv4 and IPv6 in one column, with a range blocked as a whole. The table opens sorted by address: \`203.0.113.9\` before \`203.0.113.10\`, and IPv6 after IPv4. An IPv4 address written inside an IPv6 one, \`::ffff:192.0.2.1\`, is an IPv6 address.`,
		{
			fence: 'csv',
			text: CLIENTS_CSV,
			name: 'clients',
			auiOptions: { sort: [{ by: 'client' }] }
		},
		`## Empty is three things

A CRM's customers, whose phone is empty in three ways: never asked (no field), cleared by support (\`null\`), left blank on a form (\`""\`). Each shows differently, and the Phone column's filter offers **Empty only** for each kind.`,
		json(customersWithPhones(), 'empty'),
		`A field only a few rows have, here a fax number, starts hidden, so it doesn't widen the table for a handful of cells. The columns button above the table says which, and shows it again.`,
		json(contacts(), 'rare'),
		`## What you can't see

Two rows that look the same. In the second, the login ends in a character of no width, the site's second letter is a Cyrillic letter that looks like a Latin a, and the attachment's name turns its own direction, so it ends in \`.pdf\` on screen and in \`.exe\` in the data. Each is marked where it sits; hover the mark for the character. Copying the value copies what the data holds.`,
		json(LOOK_ALIKES, 'look-alikes')
	]);
	return {
		file: 'tables/how-values-show',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions,
		labels: {
			Holder: { cs: 'Akcionář', sk: 'Akcionár', uk: 'Акціонер' },
			client: { cs: 'Klient', sk: 'Klient', uk: 'Клієнт' },
			requests: { cs: 'Požadavky', sk: 'Požiadavky', uk: 'Запити' },
			blocked: { cs: 'Blokováno', sk: 'Blokované', uk: 'Заблоковано' },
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
 * Generates the page of charts the Charts page leaves out: stacked bars, a pie, a treemap, lines over
 * time, spreads, quadrants, candlesticks and a heatmap, each a block with the options that draw it.
 */
export function moreChartsTutorial(): Example {
	const sold = sales(120);
	const money = (currency: string) => ({ format: 'money', currency });
	const page = markdownPage([
		`# Chart types

These are the drawings it has, each a block with the options that draw it. Every one of them is also a click away in the toolbar over a grouped table.

## Stacked bars

Sales by product, each bar split by the channel that sold it.`,
		{
			...json(sold, 'stacked'),
			auiOptions: {
				groupBy: 'product',
				chart: 'bar',
				measure: 'revenue',
				split: 'channel'
			},
			columns: SALES_OPTIONS
		},
		`## A pie

Each channel's share of the revenue. Past a handful of slices the smallest join one slice, Other; a treemap shows every one.`,
		{
			...json(sold, 'pie'),
			auiOptions: { groupBy: 'channel', chart: 'pie', measure: 'revenue' },
			columns: SALES_OPTIONS
		},
		`## A treemap

A month's cloud bill by service. Two dozen services, a few costing most of it, every one shown as a rectangle as large as its cost.`,
		{
			...json(cloudBill(), 'treemap'),
			auiOptions: { groupBy: 'service', chart: 'treemap', measure: 'cost' },
			columns: {
				cost: { ...money('USD'), aggregate: 'sum' },
				sku: { label: 'SKU' }
			}
		},
		`## Lines over time

Daily visitors over months, a line per channel, where columns would be too thin to read. Nothing was counted for three weeks in March. The pause is as wide as it was long, with a dot on each side of it.`,
		{
			...json(dailyTraffic(), 'lines'),
			auiOptions: {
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
			auiOptions: { groupBy: 'carrier', chart: 'boxPlot', measure: 'hours' },
			columns: {
				hours: { label: 'Delivery time (h)', aggregate: 'avg' }
			}
		},
		`## Quadrants

Feature ideas scored on how useful and how cool each is: which to build now, which are chores, which are toys, which to drop.`,
		{
			...json(featureIdeas(), 'quadrants'),
			auiOptions: {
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
		file: 'charts-and-graphs/chart-types',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions,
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

/**
 * Generates the page of formats beside the common ones: logs as syslog, a Java app and logfmt write
 * them, a sitemap and a Maven build file, and the typed exports of DynamoDB and Firestore.
 */
export function formatsPage(): Example {
	const page = markdownPage([
		`# More formats

The other examples each open one file in a common format. These are the formats beside them, each a block as the tool writes it. A block in a markdown page reads as the file would on its own, so each shows what opening such a file shows.

## Logs

Syslog, as a server's system log writes it: a priority, a time, the machine and the program. Lines without a level take their kind from the program.`,
		{ fence: 'log', text: syslogLog(), name: 'syslog' },
		`A Java application's log: a time, a level, the thread and the class, and a stack trace kept with the line that threw it.`,
		{ fence: 'log', text: javaLog(), name: 'java-app' },
		`logfmt, as Go and Heroku services write it: \`key=value\` pairs, each key a column.`,
		{ fence: 'log', text: logfmtLog(), name: 'logfmt' },
		`## XML

A sitemap, a flat list of a site's pages with when each changed.`,
		{ fence: 'xml', text: sitemap(), name: 'sitemap' },
		`A Maven build file: nested, with comments, which show as notes on the elements they sit above.`,
		{ fence: 'xml', text: mavenPom(), name: 'maven-pom' },
		`## Database exports

MongoDB, DynamoDB and Firestore tag each value with its type. The page reads the values: numbers sort as numbers, times format as times, and an integer too big for a JavaScript number stays exact. MongoDB's export, with \`$date\`, \`$numberDecimal\` and \`$numberLong\`:`,
		json(mongoOrders(), 'mongodb'),
		`DynamoDB's Scan, every value under its type's letter:`,
		json(dynamoScan(), 'dynamodb'),
		`Firestore's documents:`,
		json(firestoreDocuments(), 'firestore')
	]);
	return {
		file: 'logs-and-formats/more-formats',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks
	};
}
