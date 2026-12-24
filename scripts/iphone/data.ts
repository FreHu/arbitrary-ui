/**
 * Writes the made-up files the iPhone check exports and opens (see ../iphone.ts). Everything in a
 * public run can be downloaded by anyone, so nothing here comes from a real file.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CITIES, cents, DAY, random } from '../lib/random-data.ts';

/** Counts the rows of the large table. */
export const MANY = 10_000;

/** Holds the small table's rows. No two prices are alike, so each order of them is the only one. */
export const PRICES = [
	{ item: 'Desk lamp', price: 53.3, city: 'Brno' },
	{ item: 'Keyboard', price: 141.5, city: 'Prague' },
	{ item: 'Water bottle', price: 18.9, city: 'Vienna' },
	{ item: 'Headphones', price: 149, city: 'Brno' },
	{ item: 'Coffee beans', price: 21.6, city: 'Oslo' },
	{ item: 'Running shoes', price: 118.7, city: 'Prague' },
	{ item: 'Notebook', price: 4.2, city: 'Brno' },
	{ item: 'Umbrella', price: 27.4, city: 'Oslo' }
];

/** Writes `rows` as CSV: the made-up values hold no comma, quote or line break. */
const csv = (rows: Record<string, string | number>[]) =>
	`${[
		Object.keys(rows[0]).join(','),
		...rows.map((r) => Object.values(r).join(','))
	].join('\n')}\n`;

const r = random(7);

const orders = () =>
	Array.from({ length: MANY }, (_, i) => {
		const who = r.person();
		const qty = r.int(1, 9);
		const price = cents(r.between(3, 400));
		return {
			id: `ORD-${String(i + 1).padStart(5, '0')}`,
			placed: new Date(r.time(Date.UTC(2026, 0, 1), 300 * DAY, 1000))
				.toISOString()
				.slice(0, 19),
			customer: who.name,
			email: who.email,
			city: r.pick(CITIES),
			status: r.pick(['delivered', 'shipped', 'paid', 'cancelled']),
			qty,
			price,
			total: cents(qty * price),
			weight: cents(r.between(0.1, 30)),
			carrier: r.pick(['Post', 'Courier', 'Pickup']),
			parcel: `PX${r.int(100000, 999999)}`,
			last: `end-${i + 1}`
		};
	});

const sales = () =>
	Array.from({ length: 60 }, () => ({
		region: r.pick(['North', 'South', 'East', 'West']),
		channel: r.pick(['Online', 'Store']),
		revenue: cents(r.between(20, 900))
	}));

const REPORT = `# Sales by region

Sixty made-up sales, added up for each region.

\`\`\`csv #sales
${csv(sales())}\`\`\`
`;

const REPORT_OPTIONS = {
	'$.blocks.sales': {
		groupBy: 'region',
		chart: 'bar',
		measure: 'revenue',
		split: 'channel'
	}
};

const PICTURES = `# Two pictures

![The light page](light.png)

![The dark page](dark.png)
`;

/** Writes the files into `dir`, the pictures copied from the examples of the checkout at `app`. */
export function writeData(dir: string, app: string) {
	mkdirSync(dir, { recursive: true });
	const files: Record<string, string> = {
		'prices.csv': csv(PRICES),
		'orders.csv': csv(orders()),
		'report.md': REPORT,
		'report.aui.json': JSON.stringify(REPORT_OPTIONS, null, '\t'),
		'pictures.md': PICTURES
	};
	for (const [name, text] of Object.entries(files))
		writeFileSync(join(dir, name), text);
	const pictures = join(
		app,
		'packages/images/src/examples/images-and-sound/landing-page-light-and-dark'
	);
	copyFileSync(join(pictures, '1-light.png'), join(dir, 'light.png'));
	copyFileSync(join(pictures, '2-dark.png'), join(dir, 'dark.png'));
}

/**
 * Makes a page of plain HTML, to see what a preview that runs no script can still show. Its one
 * script says whether scripts run.
 */
export function plainPage(picture: string): string {
	const cells = (tag: string, words: string[]) =>
		words
			.map((w) => `<${tag} style="padding:8px;border:1px solid">${w}</${tag}>`)
			.join('');
	const columns = 'first second third fourth fifth sixth seventh last'.split(
		' '
	);
	const headings = columns.map((c) => `${c} column`);
	const row = `<tr>${cells('td', columns)}</tr>`;
	return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Plain page</title>
<body style="margin:16px;font:17px/1.5 system-ui;color:#123;background:#eef6ff">
<h1 style="color:#0a5">A page of plain HTML</h1>
<p id="scripts">Scripts don't run</p>
<noscript><p>This is the noscript text</p></noscript>
<details style="padding:8px;background:#fff"><summary>Tap to open</summary><p>Shown once opened</p></details>
<div style="overflow-x:auto;margin:16px 0"><table style="border-collapse:collapse;white-space:nowrap">
<tr>${cells('th', headings)}</tr>
${row.repeat(3)}
</table></div>
<img alt="A picture" style="width:100%" src="data:image/png;base64,${readFileSync(picture, 'base64')}">
<script>document.getElementById('scripts').textContent = 'Scripts run';</script>
</body>
</html>
`;
}
