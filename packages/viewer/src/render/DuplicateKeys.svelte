<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
	import { pathPattern, type Path } from '@arbitrary-ui/core/infer/hints';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { tooltip } from './tooltip';

	/**
	 * Shows a strip above the document when its text writes a key twice or more in one object: which keys,
	 * where, and that only the last of each is shown. With `onreveal`, a key is a button that shows
	 * it in the host's editor. Printed too: it says something about the data.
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
	const listed = $derived(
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
	const more = $derived(duplicates.length - listed.length);
</script>

<div
	class="au-duplicate-keys banner warn strip"
	role="status"
>
	<span>
		{t('document.duplicateKeys', {
			count: duplicates.length,
			n: count(duplicates.length)
		})}
	</span>
	{#each listed as d, i (i)}
		{#if onreveal}
			<button
				class="key reveal"
				use:tooltip={t('document.duplicateKeyTitle')}
				onclick={(e) => onreveal(d.path, e.currentTarget)}
			>
				{d.text}
			</button>
		{:else}
			<span class="key">{d.text}</span>
		{/if}
	{/each}
	{#if more > 0}
		<span
			>{t('document.duplicateKeysMore', { count: more, n: count(more) })}</span
		>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.strip {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0.25rem 0.75rem;
		}
		.key {
			font-family: var(--font-mono);
		}
		@media (hover: hover) {
			.reveal:hover {
				text-decoration-line: underline;
			}
		}
	}
</style>
