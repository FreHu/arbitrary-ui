// Lists the home page's hero frames: one price list, as it opens, sorted, grouped with a chart, and
// compared with last month's. `scripts/hero-frames.ts` takes each from the <arbitrary-ui> tag into
// static/hero/, light and dark, at 1x and 2x; HeroFrames.svelte steps through them.

/** Describes one frame: its file's stem, the line under it, and what it shows for a screen reader. */
export interface HeroFrame {
	name: string;
	caption: string;
	alt: string;
}

/** Sizes a desktop frame, in CSS pixels: the tag's window when it was taken. */
export const FRAME = { width: 560, height: 380 };
/** Sizes the phone's one frame, which shows fewer columns in a narrower window. */
export const PHONE_FRAME = { width: 340, height: 300 };

/** Names the file every frame shows, as its window's title. */
export const FRAME_FILE = 'price-list.2026-10.csv';

export const HERO_FRAMES: HeroFrame[] = [
	{
		name: 'text',
		caption: 'The file as it opens',
		alt: 'A price list in CSV as text: SKUs, names, categories, prices and stock, in no order.'
	},
	{
		name: 'sorted',
		caption: 'Sorted by price',
		alt: 'The same price list as a table, sorted by price from the highest, each category a colored chip.'
	},
	{
		name: 'grouped',
		caption: 'Grouped by category, with a chart',
		alt: 'The price list grouped by category, with a bar chart of the stock in each.'
	},
	{
		name: 'compared',
		caption: 'Compared with last month’s',
		alt: 'The price list compared with September’s: 3 added, 2 removed, 5 changed. Each changed price shows beside the old one: the standing desk down from 549.00 to 499.00.'
	}
];

/**
 * Names the frame that shows first, and alone on a phone or for a reader who asked for less
 * motion: the one that shows most of the product.
 */
export const STILL = 'grouped';
