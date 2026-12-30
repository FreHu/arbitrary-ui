import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { formatOf } from '@arbitrary-ui/viewer/source';

/** Names the extension a text that no file holds is saved with, by what it reads as. */
export const SAVED_EXTENSION: Record<TextFormat, string> = {
	json: 'json',
	yaml: 'yaml',
	toml: 'toml',
	csv: 'csv',
	ndjson: 'log',
	log: 'log',
	markdown: 'md',
	xml: 'xml',
	jwt: 'jwt'
};

/** Finds the extension under which `text`, pasted with no name, reads as it does without one. */
export function extensionFor(text: string): string {
	try {
		const read = parseResponse(text);
		return typeof read.value === 'string'
			? 'txt'
			: SAVED_EXTENSION[formatOf(read)];
	} catch {
		// Half of a JSON text: its error is said as JSON's.
		return 'json';
	}
}
