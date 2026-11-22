<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
	import { pathPattern, type Path } from '@arbitrary-ui/core/infer/hints';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import PlacesStrip from './PlacesStrip.svelte';

	/**
	 * Shows a strip above the document when its text writes a key twice or more in one object: which keys,
	 * where, and that only the last of each is shown.
	 */
	let {
		duplicates,
		locale,
		onreveal
	}: {
		duplicates: DuplicateKey[];
		locale?: string;
		/** Shows the key at `path` in the source, `from` the button clicked; unset where the host has none to show. */
		onreveal?: (path: Path, from: Element) => void;
	} = $props();

	/** Counts the keys listed before "…and N more". */
	const SHOWN = 3;
	const count = (n: number) => formatCount(n, locale);
	const places = $derived(
		duplicates.slice(0, SHOWN).map((d) => {
			const path = [...d.path, d.key];
			return {
				path,
				text: t('document.duplicateKey', {
					path: pathPattern(path),
					count: d.count,
					n: count(d.count)
				})
			};
		})
	);
	const more = $derived(duplicates.length - places.length);
</script>

<PlacesStrip
	kind="duplicate-keys"
	intro={t('document.duplicateKeys', {
		count: duplicates.length,
		n: count(duplicates.length)
	})}
	{places}
	more={more > 0
		? t('document.duplicateKeysMore', { count: more, n: count(more) })
		: undefined}
	revealTitle={t('document.duplicateKeyTitle')}
	{onreveal}
/>
