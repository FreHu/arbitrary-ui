import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import {
	diagramName,
	drawnDiagram,
	expectLeftAsCode,
	showHiddenCodeOf,
	showMermaid,
	svgFileOf
} from './diagram-page-testing';
import { t } from './i18n/index';

describe('Mermaid class diagrams', () => {
	showMermaid(
		[
			'classDiagram',
			'  class Shipment {',
			'    <<abstract>>',
			'    +String number',
			'    -List~Parcel~ parcels',
			'    +weight() Decimal',
			'    +track()*',
			'    +count()$ int',
			'  }',
			'  class Parcel',
			'  Parcel : +String sku',
			'  Shipment <|-- Express',
			'  Shipment "1" *-- "many" Parcel : holds',
			'  Courier o-- Shipment',
			'  Express ..> Courier',
			'  note for Courier "Picked each morning"'
		].join('\n'),
		'classDiagram\n  A <|-- B\n  A ~~> B'
	);

	it('draw boxes of three compartments, relations with UML ends, cardinalities, a note', async () => {
		const svg = await drawnDiagram(diagramName('diagrams.classes', 4));
		const boxes = [...svg.querySelectorAll('.class-box')];
		expect(
			boxes.map((b) => b.querySelector('.name')?.textContent?.trim())
		).toEqual(['Shipment', 'Parcel', 'Express', 'Courier']);
		const shipment = boxes[0];
		expect(shipment.querySelector('.annotation')?.textContent?.trim()).toBe(
			'«abstract»'
		);
		const members = [...shipment.querySelectorAll('.member')];
		expect(members.map((m) => m.textContent?.trim())).toEqual([
			'+String number',
			'-List<Parcel> parcels',
			'+weight() : Decimal',
			'+track()',
			'+count() : int'
		]);
		const text = (m: Element) => getComputedStyle(m.querySelector('text')!);
		expect(text(members[3]).fontStyle).toBe('italic');
		expect(text(members[4]).textDecorationLine).toBe('underline');
		// Each compartment under the last: the name, the attributes, the methods.
		const tops = [shipment.querySelector('.name')!, ...members].map(
			(e) => e.getBoundingClientRect().top
		);
		expect(tops).toEqual([...tops].sort((a, b) => a - b));
		expect(shipment.querySelectorAll('path.box')).toHaveLength(2);

		/** Reads which end a line's marker draws: `url(#…-diamond-open-start)` is `diamond-open`. */
		const end = (e: Element, side: string) =>
			/-(triangle|diamond-open|diamond|arrow)-(?:start|end)\)$/.exec(
				e.getAttribute(`marker-${side}`) ?? ''
			)?.[1] ?? '';
		const ends = [...svg.querySelectorAll('.edge')].map(
			(e) => `${end(e, 'start')}>${end(e, 'end')}`
		);
		expect(ends).toEqual(['triangle>', 'diamond>', 'diamond-open>', '>arrow']);
		expect(svg.querySelector('.edge.dotted')).not.toBeNull();
		expect(
			[...svg.querySelectorAll('.count')].map((c) => c.textContent?.trim())
		).toEqual(['1', 'many']);
		expect(svg.querySelector('.edge-label')?.textContent?.trim()).toBe('holds');
		expect(svg.querySelector('.note')).not.toBeNull();
		// The frame defines each end it uses.
		for (const end of ['triangle-start', 'diamond-start', 'arrow-end'])
			expect(svg.querySelector(`marker[id$="-${end}"]`)).not.toBeNull();

		if (import.meta.env.VITE_SHOT) {
			const figure = svg.closest('figure')!;
			await page.screenshot({
				path: `${import.meta.env.VITE_SHOT}/class-light.png`,
				element: figure
			});
			document.documentElement.dataset.colorScheme = 'dark';
			await page.screenshot({
				path: `${import.meta.env.VITE_SHOT}/class-dark.png`,
				element: figure
			});
			delete document.documentElement.dataset.colorScheme;
		}

		// The code stays, hidden, for search and copying; the menu shows it.
		await showHiddenCodeOf(svg, (menu) =>
			expect
				.element(
					menu.getByRole('menuitemradio', {
						name: t('diagrams.towards', { direction: 'LR' })
					})
				)
				.toBeVisible()
		);

		const file = svgFileOf(svg);
		expect(file).toContain('Shipment');
	});

	it('leave a diagram with a line it can’t read as code', async () => {
		await expectLeftAsCode(/A ~~> B/);
	});
});
