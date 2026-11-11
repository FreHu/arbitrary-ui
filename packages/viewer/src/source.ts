import type { Path } from '@arbitrary-ui/core/infer/hints';
import {
	locate,
	type TextFormat,
	type TextRange
} from '@arbitrary-ui/core/infer/locate';
import type { Parsed } from '@arbitrary-ui/core/infer/wire';

/** What a parse read the text as: the format `locate` and `pathAt` need to map values to text. */
export function formatOf(r: Parsed): TextFormat {
	if (r.markdown) return 'markdown';
	if (r.yaml) return 'yaml';
	if (r.xml) return 'xml';
	if (r.csv) return 'csv';
	return r.log ? 'log' : 'json';
}

/**
 * An Alt+click on a rendered value (`data-path`): its path, and where that sits in the text, if
 * anywhere (a converted column's values aren't in it). Undefined for any other click.
 */
export function altClickedValue(
	e: MouseEvent,
	text: string,
	format: TextFormat
): { path: Path; range: TextRange | undefined } | undefined {
	if (!e.altKey) return undefined;
	const at = (e.target as Element).closest<HTMLElement>('[data-path]');
	if (!at?.dataset.path) return undefined;
	const path = JSON.parse(at.dataset.path) as Path;
	return { path, range: locate(text, path, format) };
}
