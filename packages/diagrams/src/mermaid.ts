// The Mermaid diagrams this plugin draws: flowcharts (most of what's written). Any other kind,
// and a flowchart it can't read whole, stays the code it is.
import { parseFlowchart, type Flowchart } from './flowchart';

/** Read once a text: the viewer asks whether it draws a block, then the component draws it. */
const read = new Map<string, Flowchart | undefined>();

/** The diagram a ```mermaid block holds, when it's one this draws. */
export function readMermaid(code: string): Flowchart | undefined {
	if (read.has(code)) return read.get(code);
	// Front matter (`---\ntitle: …\n---`) says how to draw it, not what: left out.
	const chart = parseFlowchart(
		code.replace(/^\s*---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
	);
	if (read.size > 200) read.clear();
	read.set(code, chart);
	return chart;
}
