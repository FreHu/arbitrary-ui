// Words what a file's line says past its name, and why an open document lists nothing: for the list and the diagram.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';
import type { FileNode, Read } from './linked-files.svelte.ts';

/** Says what there is to know of a file past its name; `grouped`, a heading over it says whether it shows or is missing. */
export function toldOf(
	{ file: { times, found, shown }, inside }: FileNode,
	format: (n: number) => string,
	grouped: boolean
): string {
	return [
		inside === 'top' && t('linked.isThis'),
		inside === 'above' && t('linked.isAbove'),
		!grouped && shown && t('linked.isShown'),
		times > 1 && t('linked.times', { count: times, n: format(times) }),
		!grouped && found === 'missing' && t('linked.notFound'),
		found === 'outside' && t('linked.outside')
	]
		.filter(Boolean)
		.join(' · ');
}

/** Says why an open document lists no files; undefined for one that does. */
export function noteOf(read: Read): string | undefined {
	if (read.kind === 'reading') return t('linked.reading');
	if (read.kind === 'slow') return t('linked.slow');
	if (read.kind === 'read')
		return read.files.length ? undefined : t('linked.none');
	return read.error !== undefined
		? t('linked.failedBecause', { reason: reasonOf(read.error) })
		: t('linked.failed');
}
