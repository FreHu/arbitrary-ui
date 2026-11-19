/** Describes a node of a DevTools CPU profile (`Profiler.stop`). */
export interface ProfileNode {
	id: number;
	callFrame: { functionName: string; url: string; lineNumber: number };
	children?: number[];
}

/** Formats a profile node as a line of a report: `name  file.js:12`. */
export function frameLabel(n: ProfileNode): string {
	const f = n.callFrame;
	const file = f.url.split('/').pop()?.split('?')[0] ?? '';
	return `${f.functionName || '(anonymous)'}  ${file}:${f.lineNumber + 1}`;
}
