// Reads the Mermaid diagrams this plugin draws: flowcharts, sequence and state diagrams (most of what's
// written), class and entity relationship diagrams, Gantt charts, timelines, user journeys, git graphs and
// mind maps, and pie, quadrant and XY charts, which the viewer already draws. Any other kind, and one it
// can't read whole, stays the code it is.
import { parseClasses, type ClassDiagram } from './classes';
import { parseEntities, type EntityDiagram } from './entities';
import { parseFlowchart, type Flowchart } from './flowchart';
import { parseGantt, type Gantt } from './gantt';
import { parseGitGraph, type GitGraph } from './gitgraph';
import { parseJourney, type Journey } from './journey';
import { parseMindmap, type Mindmap } from './mindmap';
import { parsePie, type Pie } from './pie';
import { parseQuadrant, type Quadrant } from './quadrant';
import { parseSequence, type Sequence } from './sequence';
import { parseStates } from './states';
import { parseTimeline, type Timeline } from './timeline';
import { takeDescribed, type Described } from './source-lines';
import { parseXyChart, type XyChart } from './xychart';

/** Leaves out `K` from each member of a union, keeping it a union. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
	? Omit<T, K>
	: never;

/** Describes a diagram this draws, with what its `accTitle` and `accDescr` tell a screen reader. */
export type MermaidDiagram = (
	| { kind: 'flowchart' | 'state'; chart: Flowchart }
	| { kind: 'sequence'; diagram: Sequence }
	| { kind: 'pie'; pie: Pie }
	| { kind: 'quadrant'; chart: Quadrant }
	| { kind: 'xychart'; chart: XyChart }
	| { kind: 'journey'; journey: Journey }
	| { kind: 'timeline'; timeline: Timeline }
	| { kind: 'gitgraph'; graph: GitGraph }
	| { kind: 'mindmap'; map: Mindmap }
	| { kind: 'class'; diagram: ClassDiagram }
	| { kind: 'er'; diagram: EntityDiagram }
	| { kind: 'gantt'; gantt: Gantt }
) & { described: Described };

/** Remembers each text it reads, so it reads once: the viewer asks whether it draws a block, then the component draws it. */
const read = new Map<string, MermaidDiagram | undefined>();

/** Returns the diagram a ```mermaid block holds, when it's one this draws. */
export function readMermaid(code: string): MermaidDiagram | undefined {
	if (read.has(code)) return read.get(code);
	// Front matter (`---\ntitle: …\n---`) says how to draw it, not what: left out, but for the
	// configuration a reader needs to read the diagram (a git graph's main branch).
	// The lines for screen readers come out first, the same in every kind: no reader meets them.
	const front = /^\s*---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(code);
	// A `%%{init: …}%%` directive written over several lines is put on one: every reader skips a
	// `%%` line, and the git graph reads its main branch from it.
	const body = (front ? code.slice(front[0].length) : code).replace(
		/%%\{[\s\S]*?\}%%/g,
		(d) => d.replace(/\s*\r?\n\s*/g, ' ')
	);
	const { text, described } = takeDescribed(body);
	if (read.size > 200) read.clear();
	const found = readText(text, front?.[1] ?? '');
	const diagram = found && { ...found, described };
	read.set(code, diagram);
	return diagram;
}

function readText(
	text: string,
	/** Holds the front matter, where a git graph may name its main branch. */
	front: string
): DistributiveOmit<MermaidDiagram, 'described'> | undefined {
	const flowchart = parseFlowchart(text);
	if (flowchart) return { kind: 'flowchart', chart: flowchart };
	const states = parseStates(text);
	if (states) return { kind: 'state', chart: states };
	const sequence = parseSequence(text);
	if (sequence) return { kind: 'sequence', diagram: sequence };
	const pie = parsePie(text);
	if (pie) return { kind: 'pie', pie };
	const quadrant = parseQuadrant(text);
	if (quadrant) return { kind: 'quadrant', chart: quadrant };
	const journey = parseJourney(text);
	if (journey) return { kind: 'journey', journey };
	const timeline = parseTimeline(text);
	if (timeline) return { kind: 'timeline', timeline };
	const gitGraph = parseGitGraph(text, front);
	if (gitGraph) return { kind: 'gitgraph', graph: gitGraph };
	const mindmap = parseMindmap(text);
	if (mindmap) return { kind: 'mindmap', map: mindmap };
	const classes = parseClasses(text);
	if (classes) return { kind: 'class', diagram: classes };
	const entities = parseEntities(text);
	if (entities) return { kind: 'er', diagram: entities };
	const gantt = parseGantt(text);
	if (gantt) return { kind: 'gantt', gantt };
	const xy = parseXyChart(text);
	return xy && { kind: 'xychart', chart: xy };
}
