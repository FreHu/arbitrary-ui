// The page on a Shopify product export: a made-up shop's products in the format Shopify documents, a
// price to change in place, and the next export compared with it.
import { combineFiles } from './core.ts';
import { csv } from '../lib/text-formats.ts';
import type { Example } from './example.ts';
import { markdownPage } from './markdown-page.ts';

/**
 * Lists every column of Shopify's own template, in its order
 * (https://help.shopify.com/en/manual/products/import-export/using-csv), with one metafield and two
 * markets, whose columns each shop names itself.
 */
const HEADERS = [
	'Title',
	'URL handle',
	'Description',
	'Vendor',
	'Product category',
	'Type',
	'Tags',
	'Published on online store',
	'Status',
	'SKU',
	'Barcodes',
	'Option1 name',
	'Option1 value',
	'Option1 LinkedTo',
	'Option2 name',
	'Option2 value',
	'Option2 LinkedTo',
	'Option3 name',
	'Option3 value',
	'Option3 LinkedTo',
	'Price',
	'Compare-at price',
	'Cost per item',
	'Charge tax',
	'Inventory tracker',
	'Inventory quantity',
	'Continue selling when out of stock',
	'Weight value (grams)',
	'Weight unit for display',
	'Requires shipping',
	'Fulfillment service',
	'Product image URL',
	'Image position',
	'Image alt text',
	'Variant image URL',
	'Gift card',
	'SEO title',
	'SEO description',
	'Google Shopping / Google Product Category',
	'Google Shopping / Gender',
	'Google Shopping / Age Group',
	'Google Shopping / MPN',
	'Google Shopping / Condition',
	'Google Shopping / Custom Product',
	'Material (product.metafields.custom.material)',
	'Included / Czechia',
	'Price / International',
	'Compare-at price / International',
	'Included / International'
] as const;

type Header = (typeof HEADERS)[number];

interface Product {
	title: string;
	handle: string;
	description: string;
	vendor: string;
	category: string;
	type: string;
	material: string;
	/** Names what its variants differ by; one that comes in one form has `Title`, `Default Title`. */
	option: string;
	/** `cost`: what the shop pays for it; unset, a share of the price. */
	variants: {
		value: string;
		sku: string;
		price: string;
		grams: number;
		cost?: string;
	}[];
	photos: number;
}

const variants = (
	price: string,
	grams: number,
	values: Record<string, string>
): Product['variants'] =>
	Object.entries(values).map(([sku, value]) => ({ sku, value, price, grams }));

const PRODUCTS: Product[] = [
	{
		title: 'Crème Brûlée Candle',
		handle: 'creme-brulee-candle',
		description: 'Soy wax, <strong>40 h</strong> burn.\nPoured by hand.',
		vendor: 'Kiln & Wick',
		category: 'Home & Garden > Decor > Home Fragrances > Candles',
		type: 'Candles',
		material: 'soy wax',
		option: 'Size',
		variants: [
			{ value: '200 g', sku: '1E2', price: '14.90', grams: 380 },
			{ value: '400 g', sku: '1E3', price: '22.90', grams: 690 }
		],
		photos: 3
	},
	{
		title: 'Marinière Tee, Kids',
		handle: 'mariniere-tee-kids',
		description: 'Striped cotton jersey. "Roomy" fit.',
		vendor: 'Little Harbour',
		category: 'Apparel & Accessories > Clothing > Clothing Tops > T-Shirts',
		type: 'T-shirts',
		material: 'cotton',
		option: 'Age',
		variants: variants('19.50', 120, {
			'MAR-1': '3-4',
			'MAR-2': '5-6',
			'MAR-3': '10-12'
		}),
		photos: 2
	},
	{
		title: 'Žilina Wool Scarf',
		handle: 'zilina-wool-scarf',
		description: '100% merino, 180 × 30 cm',
		vendor: 'Horal Mill',
		category:
			'Apparel & Accessories > Clothing Accessories > Scarves & Shawls > Scarves',
		type: 'Scarves',
		material: 'merino wool',
		option: 'Color',
		variants: variants('39.50', 180, {
			'00412': 'Écru',
			'00413': 'Rosé',
			'00414': 'Moss'
		}),
		photos: 4
	},
	{
		title: 'Notebook A5',
		handle: 'notebook-a5',
		description: 'Dotted, 96 pages, opens flat',
		vendor: 'Plain Paper Co.',
		category:
			'Office Supplies > General Office Supplies > Paper Products > Notebooks & Notepads',
		type: 'Stationery',
		material: 'recycled paper',
		option: 'Title',
		variants: variants('6.50', 210, { '00520': 'Default Title' }),
		photos: 3
	},
	{
		title: 'Café au Lait Bowl',
		handle: 'cafe-au-lait-bowl',
		description: '<p>Stoneware, glazed inside.</p><p>Dishwasher safe.</p>',
		vendor: 'Kiln & Wick',
		category:
			'Home & Garden > Kitchen & Dining > Tableware > Dinnerware > Bowls',
		type: 'Tableware',
		material: 'stoneware',
		option: 'Size',
		variants: [
			{ value: 'Small', sku: '2E1', price: '16.00', grams: 340 },
			{ value: 'Large', sku: '2E2', price: '21.00', grams: 520 }
		],
		photos: 1
	},
	{
		title: 'Brass Hook',
		handle: 'brass-hook',
		description: 'Solid brass, screws included',
		vendor: 'Horal Mill',
		category: 'Hardware > Hardware Accessories > Hooks, Buckles & Fasteners',
		type: 'Hardware',
		material: 'brass',
		option: 'Screw size, in',
		variants: variants('8.40', 65, { '03-04': '1/2', '03-05': '3/4' }),
		photos: 2
	},
	{
		title: 'Linen Tea Towel',
		handle: 'linen-tea-towel',
		description: '45 × 70 cm, with a loop',
		vendor: 'Horal Mill',
		category: 'Home & Garden > Linens & Bedding > Kitchen Linens > Tea Towels',
		type: 'Textiles',
		material: 'linen',
		option: 'Color',
		variants: variants('12.00', 90, { '00730': 'Natural', '00731': 'Sage' }),
		photos: 3
	},
	{
		title: 'USB-C Cable',
		handle: 'usb-c-cable',
		description: 'Up to 100 W, braided',
		vendor: 'Plain Paper Co.',
		category:
			'Electronics > Electronics Accessories > Cables > Data Transfer Cables',
		type: 'Cables',
		material: 'nylon',
		option: 'Length',
		variants: variants('9.00', 45, { '5E1': '0.5 m', '5E2': '1 m' }),
		photos: 1
	}
];

const NEW_PRODUCT: Product = {
	title: 'Advent Candle',
	handle: 'advent-candle',
	description: 'Burns down a day at a time',
	vendor: 'Kiln & Wick',
	category: 'Home & Garden > Decor > Home Fragrances > Candles',
	type: 'Candles',
	material: 'beeswax',
	option: 'Title',
	variants: variants('18.00', 450, { '1E4': 'Default Title' }),
	photos: 1
};

/** Holds the price that changed by the next export: which SKU's, and to what. */
const RAISED = { sku: 'MAR-2', price: '21.50' };

/**
 * Makes a barcode from a range GS1 keeps for use inside a shop (it starts with 2), so it is no real
 * product's: 13 digits, or a UPC written with its leading zero. The last digit checks the rest.
 */
function barcode(n: number): string {
	const digits = `${n % 2 ? '02' : '20'}${String(n * 1013).padStart(10, '0')}`;
	const sum = [...digits].reduce(
		(s, d, i) => s + Number(d) * (i % 2 ? 3 : 1),
		0
	);
	return digits + ((10 - (sum % 10)) % 10);
}

/** Gives what the shop pays for a variant, which a price raised later doesn't change. */
const costOf = (v: Product['variants'][number]) =>
	v.cost ?? (Number(v.price) * 0.4).toFixed(2);

/**
 * Writes a product's rows as Shopify's export does: a row per variant and per photo beyond them, the
 * product's own fields on the first alone. `n` numbers its barcodes.
 */
function rowsOf(p: Product, n: number): string[][] {
	const count = Math.max(p.variants.length, p.photos);
	return Array.from({ length: count }, (_, i) => {
		const row: Partial<Record<Header, string>> = { 'URL handle': p.handle };
		if (i === 0)
			Object.assign(row, {
				Title: p.title,
				Description: p.description,
				Vendor: p.vendor,
				'Product category': p.category,
				Type: p.type,
				'Published on online store': 'true',
				Status: 'active',
				'Option1 name': p.option,
				'Gift card': 'false',
				'SEO title': p.title,
				'Google Shopping / Condition': 'new',
				'Google Shopping / Custom Product': 'false',
				'Material (product.metafields.custom.material)': p.material,
				'Included / Czechia': 'true',
				'Included / International': 'true'
			} satisfies typeof row);
		const v = p.variants.at(i);
		if (v)
			Object.assign(row, {
				SKU: v.sku,
				Barcodes: barcode(n * 10 + i),
				'Option1 value': v.value,
				Price: v.price,
				'Cost per item': costOf(v),
				'Charge tax': 'true',
				'Inventory tracker': 'shopify',
				'Inventory quantity': String((n * 17 + i * 7) % 60),
				'Continue selling when out of stock': 'deny',
				'Weight value (grams)': String(v.grams),
				'Weight unit for display': 'g',
				'Requires shipping': 'true',
				'Fulfillment service': 'manual'
			} satisfies typeof row);
		if (i < p.photos)
			Object.assign(row, {
				'Product image URL': `https://example.com/${p.handle}-${i + 1}.jpg`,
				'Image position': String(i + 1),
				'Image alt text': `${p.title}, photo ${i + 1}`
			} satisfies typeof row);
		return HEADERS.map((h) => row[h] ?? '');
	});
}

/** Writes an export of `products`, each with the number its barcodes go by. */
const exportOf = (products: [Product, number][]) =>
	csv([[...HEADERS], ...products.flatMap(([p, n]) => rowsOf(p, n))]);

/** Writes the made-up shop's export, and its next one: a price raised, a product added at the top. */
export function shopifyExports(): { first: string; next: string } {
	const numbered = PRODUCTS.map((p, i): [Product, number] => [p, i + 1]);
	const raised = numbered.map(([p, n]): [Product, number] => [
		{
			...p,
			variants: p.variants.map((v) =>
				v.sku === RAISED.sku
					? { ...v, price: RAISED.price, cost: costOf(v) }
					: v
			)
		},
		n
	]);
	return {
		first: exportOf(numbered),
		next: exportOf([[NEW_PRODUCT, PRODUCTS.length + 1], ...raised])
	};
}

/**
 * Lists codes of the export as Excel 16 left them on 2026-12-22, a CSV of them opened and saved as CSV
 * again. Its dates follow the computer's regional settings.
 */
const AFTER_EXCEL = [
	['2000000101309', '2E+12'],
	['00412', '412'],
	['1E3', '1.00E+03'],
	['MAR-2', '2-Mar'],
	['3-4', '4-Mar']
];

/** Generates the page: the export to change a price in, then the next export against it. */
export function shopifyProductExport(): Example {
	const { first, next } = shopifyExports();
	// Hidden in both tables, so the codes and the prices fit beside each other.
	const hidden: Header[] = [
		'Description',
		'Vendor',
		'Product category',
		'Type',
		'Published on online store',
		'Status',
		'Option1 name',
		'Product image URL'
	];
	const options = {
		...Object.fromEntries(hidden.map((h) => [h, { hidden: true }])),
		'$.blocks.two-exports[].Barcodes': { hidden: true },
		'$.blocks.products': { valueDistribution: false }
	};
	const page = markdownPage([
		`# A Shopify product export

A made-up shop's products, in the format Shopify documents for its product export. Each variant has a row, and so has each extra photo. A product's title is on its first row only.

Excel 16 opened a CSV file with some of this export's codes and saved it again, with nothing typed in between:

| In the file | After Excel |
| --- | --- |
${AFTER_EXCEL.map(([was, now]) => `| \`${was}\` | \`${now}\` |`).join('\n')}

Here they show as written, and stay so when you change a price.

## Change a price

Press E to turn on **Edit**, click a price, type another, and press Enter. Only those characters change in the file.`,
		{ fence: 'csv', name: 'products', text: first },
		`## The export a week later

One price went up, and a product was added at the top. The items are matched by their SKU. The photo rows have none, so they are matched by what they hold.`,
		`[Two exports compared](a-shopify-product-export/two-exports.json "embed")`,
		`To compare two exports of your own, open both files together.`
	]);
	return {
		file: 'tables/a-shopify-product-export',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: { ...page.auiOptions, ...options },
		beside: {
			'two-exports.json': {
				text: combineFiles([
					{ name: '14 December.csv', text: first },
					{ name: '21 December.csv', text: next }
				]).text,
				asBuilt: true,
				auiOptions: {
					$: { view: 'diff', compare: { by: 'SKU' } },
					Price: { decimals: 2 }
				}
			}
		}
	};
}
