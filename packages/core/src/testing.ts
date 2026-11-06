import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The text of a file in the examples package, for specs that check the parsers against the
 * examples. By path rather than by import: core depends on nothing above it.
 */
export const exampleText = (path: string) =>
	readFileSync(
		join(import.meta.dirname, '..', '..', 'examples', 'src', path),
		'utf8'
	);
