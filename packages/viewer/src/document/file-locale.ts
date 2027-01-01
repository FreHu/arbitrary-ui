// Reads and states the locale a file writes its numbers and dates in (the `sourceLocale` option), for the menu beside
// Save view, which picks it.
import { optionsAt } from '@arbitrary-ui/core/infer/aui';
import type { DocumentRead } from './read';
import { type ChoiceBase, type ViewChoices } from './view-choices.svelte';

/** Holds the file's locale as it is stated, and states another; undefined works it out from the file. */
export interface FileLocale {
	current: string | undefined;
	set: (locale: string | undefined) => void;
}

/**
 * Gives how the locale of the document `read` is stated, by the files' options and the reader's choices over them;
 * undefined for one with no text whose numbers and dates it says anything of.
 */
export function fileLocaleOf(
	read: DocumentRead,
	base: ChoiceBase,
	choices: ViewChoices
): FileLocale | undefined {
	if (!read.hasValue || read.fromBytes || read.readFrom === undefined)
		return undefined;
	if (typeof read.value !== 'object' || read.token) return undefined;
	const chosen = choices.chosen([], 'sourceLocale', { exact: true });
	const written = optionsAt(base, [])?.sourceLocale;
	return {
		current: chosen === undefined ? written : (chosen ?? undefined),
		set: (locale) =>
			choices.set(
				[],
				'sourceLocale',
				// What the file says needs no choice; nothing stated takes off what it says.
				locale === written ? undefined : (locale ?? null),
				{ exact: true }
			)
	};
}
