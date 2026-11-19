/**
 * Holds the examples package's files, for specs that check the parsers against the examples. By path
 * rather than by import: core depends on nothing above it. Each is read only when asked for, as
 * the huge example is ~20 MB.
 */
const EXAMPLES = import.meta.glob<string>(
	'../../examples/src/**/*.{json,log,csv}',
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
