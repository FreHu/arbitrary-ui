// Narrows the view to one part of the document, and widens it again: the select option on `$`, set as
// a choice of the view, so Save view writes it to the aui file like any other.
import {
	pathPattern,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import type { ViewChoices } from './view-choices.svelte';

/** Shows only the value at `path` of the document (`$.data.search.nodes`). */
export function showOnly(choices: ViewChoices, path: Path) {
	choices.set([], 'select', pathPattern(path), { exact: true });
}

/**
 * Shows the value at `path` of the document, or all of it for `[]`: a step back up the trail.
 * The whole document turns the files' own `select` off, or forgets the reader's where the files set none.
 */
export function showFrom(
	choices: ViewChoices,
	path: Path,
	fileOptions: AuiOptions | undefined
) {
	if (path.length) showOnly(choices, path);
	else
		choices.set([], 'select', fileOptions?.$?.select ? null : undefined, {
			exact: true
		});
}
