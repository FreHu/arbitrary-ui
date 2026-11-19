// Reads Mermaid's pie charts (```mermaid with `pie`) into a title and its slices for the viewer's
// own pie chart: by Mermaid's documentation (https://mermaid.js.org/syntax/pie.html). A line it
// can't read leaves the block as its code.
import { sourceLines } from './source-lines';

export interface Pie {
	title: string;
	slices: { label: string; value: number; written: string }[];
}

/** Matches lines that describe it for screen readers: read and left out. */
const IGNORED = /^(?:accTitle|accDescr)\b/;

/** Returns the pie `source` holds, or undefined when it isn't one this reads whole. */
export function parsePie(source: string): Pie | undefined {
	// `pie`, `pie showData`, `pie title Fruit`, `pie showData title Fruit`.
	const read = sourceLines(source, /^pie(?:\s+showData)?(?:\s+title\s+(.*))?$/);
	if (!read) return undefined;
	const { head, lines } = read;
	let title = head[1]?.trim() ?? '';
	const slices: Pie['slices'] = [];
	for (const line of lines) {
		let m: RegExpExecArray | null;
		if (IGNORED.test(line)) continue;
		if ((m = /^title\s+(.*)$/.exec(line))) {
			title = m[1].trim();
			continue;
		}
		if ((m = /^"([^"]*)"\s*:\s*([0-9]*\.?[0-9]+)\s*$/.exec(line))) {
			slices.push({
				label: m[1],
				value: Number(m[2]),
				written: m[2]
			});
			continue;
		}
		return undefined;
	}
	return slices.length ? { title, slices } : undefined;
}
