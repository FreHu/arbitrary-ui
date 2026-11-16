// The Mermaid diagrams this plugin draws: flowcharts, sequence and state diagrams, most of what's
// written, and pie charts, which the viewer already draws. Any other kind, and one it can't read
// whole, stays the code it is.
import { parseFlowchart, type Flowchart } from './flowchart';
import { parsePie, type Pie } from './pie';
import { parseSequence, type Sequence } from './sequence';
import { parseStates } from './states';

export type MermaidDiagram =
	| { kind: 'flowchart' | 'state'; chart: Flowchart }
	| { kind: 'sequence'; diagram: Sequence }
	| { kind: 'pie'; pie: Pie };

/** Read once a text: the viewer asks whether it draws a block, then the component draws it. */
const read = new Map<string, MermaidDiagram | undefined>();

/** The diagram a ```mermaid block holds, when it's one this draws. */
export function readMermaid(code: string): MermaidDiagram | undefined {
	if (read.has(code)) return read.get(code);
	// Front matter (`---\ntitle: …\n---`) says how to draw it, not what: left out.
	const text = code.replace(/^\s*---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
	if (read.size > 200) read.clear();
	const diagram = readText(text);
	read.set(code, diagram);
	return diagram;
}

function readText(text: string): MermaidDiagram | undefined {
	const flowchart = parseFlowchart(text);
	if (flowchart) return { kind: 'flowchart', chart: flowchart };
	const states = parseStates(text);
	if (states) return { kind: 'state', chart: states };
	const sequence = parseSequence(text);
	if (sequence) return { kind: 'sequence', diagram: sequence };
	const pie = parsePie(text);
	return pie && { kind: 'pie', pie };
}
