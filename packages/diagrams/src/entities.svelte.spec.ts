import { describe, expect, it } from 'vitest';
import { svgFile } from '@arbitrary-ui/viewer/render/charts/svg-file';
import {
	diagramName,
	drawnDiagram,
	expectLeftAsCode,
	overlapping,
	showCodeOf,
	showMermaid
} from './diagram-page-testing';

const label = (n: number) => diagramName('diagrams.entities', n);

describe('Mermaid entity relationship diagrams', () => {
	showMermaid(
		[
			'erDiagram',
			'  CUSTOMER ||--o{ ORDER : places',
			'  CUSTOMER {',
			'    string id PK',
			'    string name "as on the invoice"',
			'  }',
			'  ORDER ||--|{ LINE : contains',
			'  ORDER {',
			'    int number PK',
			'    string customer FK',
			'  }',
			'  p[Product] |o..o{ LINE : "is in"'
		].join('\n'),
		'erDiagram\n  A ||-o{ B : broken'
	);

	it('draw each entity with its attributes, and crow’s feet at each end', async () => {
		const svg = await drawnDiagram(label(4));
		const entities = [...svg.querySelectorAll('.entity')];
		expect(
			overlapping([...entities, ...svg.querySelectorAll('.edge-label')])
		).toEqual([]);
		expect(
			entities.map((e) => e.querySelector('.title')?.textContent?.trim())
		).toEqual(['CUSTOMER', 'ORDER', 'LINE', 'Product']);
		/**
		 * Reads an entity's cells by row, each as written. Groups by the row's place the drawing sets, not
		 * the text's box: a cell with descenders (`string`) centers a pixel off from one without on Linux fonts.
		 */
		const rows = (e: Element) => {
			const out = new Map<string, string[]>();
			for (const cell of e.querySelectorAll('text.cell')) {
				const y =
					/,\s*([-\d.e]+)\)/.exec(
						cell.closest('g')?.getAttribute('transform') ?? ''
					)?.[1] ?? '';
				out.set(y, [...(out.get(y) ?? []), cell.textContent.trim()]);
			}
			return [...out.values()];
		};
		expect(rows(entities[0])).toEqual([
			['string', 'id', 'PK'],
			['string', 'name', 'as on the invoice']
		]);
		expect(rows(entities[1])).toEqual([
			['int', 'number', 'PK'],
			['string', 'customer', 'FK']
		]);
		// Columns line up: each attribute's name starts where the others' do.
		const names = [...entities[0].querySelectorAll('text.cell.name')].map(
			(c) => c.getBoundingClientRect().left
		);
		expect(names[0]).toBeCloseTo(names[1], 0);

		const lines = [...svg.querySelectorAll('path.edge')];
		const ends = lines.map((l) =>
			[l.getAttribute('marker-start'), l.getAttribute('marker-end')].map(
				(m) => /-er-([\w-]+)\)$/.exec(m ?? '')?.[1]
			)
		);
		expect(ends).toEqual([
			['exactly-one', 'zero-or-more'],
			['exactly-one', 'one-or-more'],
			['zero-or-one', 'zero-or-more']
		]);
		// A relationship that doesn't identify is dashed.
		const dash = (l: Element) => getComputedStyle(l).strokeDasharray;
		expect(dash(lines[0])).toBe('none');
		expect(dash(lines[2])).not.toBe('none');
		expect(
			[...svg.querySelectorAll('.edge-label')].map((l) => l.textContent?.trim())
		).toEqual(['places', 'contains', 'is in']);
		// Each end's marker is drawn: its id is on the page.
		for (const id of ends.flat())
			expect(svg.querySelector(`marker[id$="-er-${id}"]`)).not.toBeNull();

		// The code stays hidden under it until the menu shows it.
		expect(svg.closest('figure')!.querySelector('pre')!.checkVisibility()).toBe(
			false
		);
		await showCodeOf(svg);
		expect(svgFile(svg)).toContain('as on the invoice');
	});

	it('leave a relationship it can’t read as code', async () => {
		await expectLeftAsCode(/A \|\|-o\{ B/);
	});
});
