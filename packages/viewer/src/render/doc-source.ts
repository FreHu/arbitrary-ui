// Describes how a page hands a worker the document: as the value, or as text that parses to it.
import { parseJson } from '@arbitrary-ui/core/infer/json';
import {
	rememberWrittenAt,
	type WrittenPlace
} from '@arbitrary-ui/core/infer/values/written-digits';

/**
 * Holds JSON text that parses to the document, so the page hands the worker a string instead of the
 * value: a string copies in a tenth of the time (1M rows: 100 ms against 1.1 s). `key`: the
 * document is that field of what the text parses to (an exported page's embedded JSON).
 */
export interface DocSource {
	text: string;
	key?: string;
}

/**
 * Returns the document a worker was sent; throws on a source that doesn't parse. `written`: where its
 * numbers' written digits are (writtenPlaces), which a value copied to the worker loses.
 */
export function documentOf({
	value,
	source,
	written
}: {
	value?: unknown;
	source?: DocSource;
	written?: WrittenPlace[];
}): unknown {
	if (!source) {
		if (written?.length) rememberWrittenAt(value, written);
		return value;
	}
	const parsed = parseJson(source.text);
	return source.key === undefined
		? parsed
		: (parsed as Record<string, unknown>)[source.key];
}
