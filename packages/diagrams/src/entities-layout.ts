// Places an entity relationship diagram as a flowchart is placed (layout.ts, dagre): each entity a
// box with its name on top and a table of its attributes under it, in columns for type, name, keys
// and comment, sized to the widest of each.
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import type { Entity, EntityDiagram, Relationship } from './entities';
import type { Flowchart } from './flowchart';
import {
	flowchartJob,
	runJob,
	thenJob,
	type LayoutChoices,
	type LayoutJob
} from './layout';

const PAD_X = 10;
const PAD_Y = 6;
/** Sets the room on each side of a cell's text. */
const CELL_X = 8;
const CELL_Y = 3;
/** Sets how much wider an entity's name is drawn than measured: it's bold. */
const BOLD = 1.1;

/** Holds a cell's lines and where its text starts, from the box's left. */
export interface Cell {
	lines: string[];
	x: number;
}

export interface Row {
	/** Says where its middle is, down from the box's top. */
	y: number;
	height: number;
	/** Holds its type, name, keys and comment, the columns no attribute fills left out. */
	cells: (Cell & { column: 'type' | 'name' | 'keys' | 'comment' })[];
}

export interface PlacedEntity extends Entity {
	/** Says where its middle is. */
	x: number;
	y: number;
	width: number;
	height: number;
	title: string[];
	/** Says how tall the name on top is: the attributes start under it. */
	header: number;
	rows: Row[];
	/** Says where the lines between columns are, from the box's left. */
	dividers: number[];
}

export interface Placed {
	entities: PlacedEntity[];
	relationships: (Relationship & {
		points: { x: number; y: number }[];
		text?: Measured & { x: number; y: number };
	})[];
	width: number;
	height: number;
}

/** Returns the flowchart dagre places: the entities its nodes, the relationships its edges. */
function asFlowchart(d: EntityDiagram): Flowchart {
	return {
		direction: d.direction,
		nodes: d.entities.map((e) => ({ id: e.id, label: e.label, shape: 'rect' })),
		edges: d.relationships.map((r) => ({
			from: r.from,
			to: r.to,
			line: r.identifying ? 'solid' : 'dotted',
			start: 'none',
			end: 'none',
			// Room for a crow's foot at each end and the label between them.
			length: 2,
			...(r.label ? { label: r.label } : {})
		})),
		clusters: []
	};
}

const COLUMNS = ['type', 'name', 'keys', 'comment'] as const;

/** Lays out an entity's box from its top left: its name, then a row per attribute in shared columns. */
function table(e: Entity, measure: (text: string) => Measured) {
	const title = measure(e.label);
	const header = title.height + 2 * PAD_Y;
	const measured = e.attributes.map((a) =>
		[a.type, a.name, a.keys.join(', '), a.comment ?? ''].map((s) =>
			s ? measure(s) : undefined
		)
	);
	// A column no attribute fills takes no room.
	const widths = COLUMNS.map((_, c) =>
		Math.max(0, ...measured.map((m) => m[c]?.width ?? 0))
	);
	const used = COLUMNS.flatMap((column, c) =>
		widths[c] ? [{ column, c }] : []
	);
	const tableWidth = used.reduce((w, { c }) => w + widths[c] + 2 * CELL_X, 0);
	const width = Math.max(title.width * BOLD + 2 * PAD_X, tableWidth);
	const starts: number[] = [];
	let x = 0;
	for (const { c } of used) {
		starts.push(x);
		x += widths[c] + 2 * CELL_X;
	}
	let y = header;
	const rows: Row[] = measured.map((m) => {
		const height =
			Math.max(...used.map(({ c }) => m[c]?.height ?? 0)) + 2 * CELL_Y;
		const row: Row = {
			y: y + height / 2,
			height,
			cells: used.flatMap(({ column, c }, k) => {
				const cell = m[c];
				return cell
					? [{ column, lines: cell.lines, x: starts[k] + CELL_X }]
					: [];
			})
		};
		y += height;
		return row;
	});
	return {
		title: title.lines,
		header,
		rows,
		dividers: rows.length ? starts.slice(1) : [],
		width,
		height: y
	};
}

/** Finds where everything in `d` goes, `measure` giving a text's lines and size in the page's font. */
export function placeEntities(
	d: EntityDiagram,
	measure: (text: string) => Measured,
	choices: Omit<LayoutChoices, 'size'> = {}
): Placed {
	return runJob(entitiesJob(d, measure, choices));
}

/**
 * Measures `d` and builds what dagre needs to place it, as placeEntities does, without running dagre yet.
 * `choices` may be the menu's state: its fields are read one by one, as a spread misses getters.
 */
export function entitiesJob(
	d: EntityDiagram,
	measure: (text: string) => Measured,
	{ direction, spacing, labels }: Omit<LayoutChoices, 'size'> = {}
): LayoutJob<Placed> {
	const tables = new Map(d.entities.map((e) => [e.id, table(e, measure)]));
	const job = flowchartJob(asFlowchart(d), measure, {
		direction,
		spacing,
		labels,
		size: (n) => {
			const t = tables.get(n.id)!;
			return [t.width, t.height];
		}
	});
	return thenJob(job, (placed) => ({
		entities: d.entities.map((e, i) => {
			const { x, y, width, height } = placed.nodes[i];
			return { ...e, ...tables.get(e.id)!, x, y, width, height };
		}),
		relationships: d.relationships.map((r, i) => {
			const { points, text } = placed.edges[i];
			return { ...r, points, ...(text ? { text } : {}) };
		}),
		width: placed.width,
		height: placed.height
	}));
}
