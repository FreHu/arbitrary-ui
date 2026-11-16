// The Mermaid diagrams this plugin draws: flowcharts and sequence diagrams, most of what's written.
// Any other kind, and one it can't read whole, stays the code it is.
import { parseFlowchart, type Flowchart } from './flowchart';
import { parseSequence, type Sequence } from './sequence';

export type MermaidDiagram =
	| { kind: 'flowchart'; chart: Flowchart }
	| { kind: 'sequence'; diagram: Sequence };

/** Read once a text: the viewer asks whether it draws a block, then the component draws it. */
const read = new Map<string, MermaidDiagram | undefined>();

/** The diagram a ```mermaid block holds, when it's one this draws. */
export function readMermaid(code: string): MermaidDiagram | undefined {
	if (read.has(code)) return read.get(code);
	// Front matter (`---\ntitle: …\n---`) says how to draw it, not what: left out.
	const text = code.replace(/^\s*---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
	const chart = parseFlowchart(text);
	const sequence = chart ? undefined : parseSequence(text);
	const diagram: MermaidDiagram | undefined = chart
		? { kind: 'flowchart', chart }
		: sequence && { kind: 'sequence', diagram: sequence };
	if (read.size > 200) read.clear();
	read.set(code, diagram);
	return diagram;
}
