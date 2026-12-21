// An XY chart whose values go past the y range its author stated: the axis widens to fit, and says so.
import { describe, expect, it } from 'vitest';
import { showMermaid } from './diagram-page-testing';
import '@arbitrary-ui/viewer/render/layout.css';

const charts = () => [
	...document.querySelectorAll<HTMLElement>('figure.au-bars')
];
/** Reads each chart's note on its widened axis; undefined under one that has none. */
const notes = () =>
	charts().map((c) => c.querySelector('.widened')?.textContent?.trim());
/** Reads the numbers at the ends of each chart's value axis. */
const axes = () =>
	charts().map((c) =>
		[...c.querySelectorAll('text.axis')]
			.map((a) => a.textContent?.trim() ?? '')
			.filter((a) => /^[\d,]+$/.test(a))
	);

const ORDERS =
	'The axis is stated as 0 to 1,200; it runs to 1,500 to fit Mar (1,450) and Target in Apr (1,300).';
const TICKETS =
	'The axis is stated as 100 to 600; it starts at 20 to fit Web (40).';

describe('an XY chart past its stated y range', () => {
	showMermaid(
		'xychart-beta\n  title Orders\n  x-axis [Jan, Feb, Mar, Apr]\n  y-axis "Orders" 0 --> 1200\n  bar [800, 950, 1450, 1100]\n  line "Target" [900, 1000, 1150, 1300]',
		'xychart-beta horizontal\n  title Tickets\n  x-axis [Core, Web, Mobile]\n  y-axis "Tickets" 100 --> 600\n  bar [350, 40, 520]',
		'xychart-beta\n  title Fits\n  x-axis [A, B]\n  y-axis 0 --> 100\n  bar [20, 80]'
	);

	it('widens only the end a value goes past, and says for which values', async () => {
		await expect.poll(notes).toEqual([ORDERS, TICKETS, undefined]);
		const [orders, tickets, fits] = axes();
		expect(orders).toContain('1,500');
		expect(tickets).toEqual(expect.arrayContaining(['20', '600']));
		// As stated, where every value fits.
		expect(fits).toContain('100');
	});

	it('says the same to screen readers', async () => {
		await expect.poll(notes).toHaveLength(3);
		const names = charts().map((c) => c.getAttribute('aria-label'));
		expect(names[0]).toContain(ORDERS);
		expect(names[1]).toContain(TICKETS);
		expect(names[2]).not.toContain('axis');
	});
});
