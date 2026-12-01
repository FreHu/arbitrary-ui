/**
 * Holds the examples package's files, for specs that check the parsers against the examples. By path
 * rather than by import: core depends on nothing above it. Each is read only when asked for, as
 * the huge example is ~20 MB.
 */
const EXAMPLES = import.meta.glob<string>(
	'../../examples/src/**/*.{json,log,csv,tsv,yaml,xml}',
	{ query: '?raw', import: 'default' }
);
const at = (path: string) => `../../examples/src/${path}`;

/** The huge example is written by `npm run examples`, not committed. */
export const hasExample = (path: string) => at(path) in EXAMPLES;

export function exampleText(path: string): Promise<string> {
	const load = EXAMPLES[at(path)];
	if (!load) throw new Error(`No example ${path}`);
	return load();
}

/** Times `run` `rounds` times and returns the median in ms, for benchmarks that print their own table. */
export function medianMs(run: () => void, rounds = 7): number {
	const times: number[] = [];
	for (let r = 0; r < rounds; r++) {
		const start = performance.now();
		run();
		times.push(performance.now() - start);
	}
	times.sort((a, b) => a - b);
	return times[rounds >> 1];
}
