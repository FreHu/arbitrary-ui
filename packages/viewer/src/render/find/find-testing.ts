// Reads a document find's box, its status and the occurrence it went to, for specs.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/** Finds the find's search box, while it is open. */
export const box = () =>
	document.querySelector<HTMLInputElement>('.au-find input[type=search]');

/** Reads the find's status, e.g. "2 of 4". */
export const status = () =>
	document.querySelector('.au-find [aria-live]')?.textContent?.trim();

/** Words the find's position, e.g. "2 of 4". */
export const matchAt = (at: string, n: string) => t('find.matchAt', { at, n });

/** Finds the range of the occurrence gone to, marked more strongly than the rest. */
export const current = () =>
	[...(CSS.highlights.get('au-find-current') ?? [])][0] as Range | undefined;

/** Finds the path of the value the find's current occurrence is marked in. */
export const marked = () =>
	current()?.startContainer.parentElement?.closest<HTMLElement>('[data-path]')
		?.dataset.path;

/** Lists the paths of the values every occurrence is marked in, in the order marked. */
export const markedAll = () =>
	[...(CSS.highlights.get('au-find') ?? [])].map(
		(r) =>
			(r as Range).startContainer.parentElement?.closest<HTMLElement>(
				'[data-path]'
			)?.dataset.path
	);
