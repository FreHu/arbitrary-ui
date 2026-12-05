import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import schema from '@arbitrary-ui/examples/blocks/reading-an-api-response/openapi.json';
import Preview from './Preview.svelte';
import { auiOf } from './table-testing';
import './layout.css';

/** Tells whether a section's own chevron is turned, as an open one's is. */
const turned = (section: Element) =>
	getComputedStyle(section.querySelector(':scope > summary > svg')!).rotate
		!== 'none'
	|| getComputedStyle(section.querySelector(':scope > summary > svg')!)
		.transform !== 'none';

describe('nested sections', () => {
	it('a collapsed section inside an open one shows a collapsed chevron', async () => {
		await render(Preview, { value: schema });
		await expect
			.poll(() => document.querySelector('details.au-section[open]'))
			.toBeTruthy();
		const sections = [...document.querySelectorAll('details.au-section')];
		const open = sections.find((s) => s.hasAttribute('open'))!;
		expect(turned(open)).toBe(true);
		const closedInsideOpen = sections.find(
			(s) =>
				!s.hasAttribute('open') && s.parentElement?.closest('details[open]')
		);
		expect(closedInsideOpen).toBeTruthy();
		expect(turned(closedInsideOpen!)).toBe(false);
	});
});

describe('the heading option', () => {
	it('heads the page, above whatever the data is titled', async () => {
		const screen = await render(Preview, {
			value: { title: 'Internal title', orders: [{ id: 1 }, { id: 2 }] },
			auiOptions: { $: { heading: 'Q3 returns' } }
		});
		const h1 = screen.getByRole('heading', { level: 1 });
		await expect.element(h1).toHaveTextContent('Q3 returns');
		// First on the page but for the search's button, and the only page heading.
		expect(
			document.querySelector(
				'.au-root > .au-doc > :not(.au-find-opener, .au-find)'
			)
		).toBe(h1.element());
		expect(document.querySelectorAll('h1')).toHaveLength(1);
		expect(parseFloat(getComputedStyle(h1.element()).fontSize)).toBeGreaterThan(
			24
		);
		await expect.element(screen.getByText('Internal title')).toBeVisible();
	});
});

describe('the text option', () => {
	it('sets a field as a heading in place of its name, and others bold, italic, underlined', async () => {
		const screen = await render(Preview, {
			value: {
				summary: 'Returns rose 12%',
				owner: 'Jana Nováková',
				note: 'Check the depot',
				orders: [
					{ id: 1, status: 'paid' },
					{ id: 2, status: 'open' }
				]
			},
			auiOptions: auiOf(
				'{"summary": {"text": ["h2", "italic"]}, "owner": {"text": "bold"}, "note": {"text": "underline"}, "status": {"text": "h3"}}'
			)
		});
		const h2 = screen.getByRole('heading', {
			level: 2,
			name: 'Returns rose 12%'
		});
		await expect.element(h2).toBeVisible();
		expect(getComputedStyle(h2.element()).fontStyle).toBe('italic');
		// Its field's name is left to screen readers.
		await expect.element(screen.getByText('Summary')).toHaveClass('sr-only');

		const style = (text: string) =>
			getComputedStyle(screen.getByText(text).element());
		expect(Number(style('Jana Nováková').fontWeight)).toBeGreaterThanOrEqual(
			700
		);
		// Drawn through the text from the element around it: a decoration isn't inherited.
		const underlined = screen
			.getByText('Check the depot')
			.element()
			.closest('.au-underline')!;
		expect(getComputedStyle(underlined).textDecorationLine).toBe('underline');
		await expect.element(screen.getByText('Owner')).toBeVisible();

		// In a table cell, a heading's looks without a heading per row.
		expect(screen.getByText('paid').element().closest('.au-h3')).toBeTruthy();
		expect(document.querySelectorAll('h3')).toHaveLength(0);
	});
});

describe('list positions', () => {
	it('a list shows no positions until its section header turns them on, the section staying open', async () => {
		await render(Preview, {
			value: { events: [{ type: 'login' }, { kind: 'purchase' }, 3] }
		});
		const markers = () =>
			[...document.querySelectorAll('.au-item > span')].map((s) =>
				s.textContent?.trim()
			);
		await expect
			.poll(() => document.querySelectorAll('.au-item').length)
			.toBe(3);
		expect(markers()).toEqual([]);
		const button = document.querySelector<HTMLButtonElement>(
			`[aria-label="${t('value.showPositions')}"]`
		)!;
		// At the summary's end, on its line, though not inside it: a control within a control.
		const summary = document.querySelector('details.au-section > summary')!;
		expect(summary.contains(button)).toBe(false);
		const [b, s] = [button, summary].map((e) => e.getBoundingClientRect());
		expect(b.top).toBeGreaterThanOrEqual(s.top);
		expect(b.bottom).toBeLessThanOrEqual(s.bottom);
		expect(s.right - b.right).toBeLessThanOrEqual(12);
		button.click();
		await expect.poll(markers).toEqual(['0', '1', '2']);
		expect(
			document.querySelector('details.au-section')!.hasAttribute('open')
		).toBe(true);
	});
});
