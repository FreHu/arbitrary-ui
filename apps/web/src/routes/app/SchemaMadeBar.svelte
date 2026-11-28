<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { SchemaBreaks } from '@arbitrary-ui/core/infer/schema-file';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import Banner from './Banner.svelte';

	/**
	 * Reports, after Export or the Schema tab made a schema from the data, where it went, and the values it leaves outside as
	 * likely mistakes, each a button that shows it in the editor. Made into the tab alone, it shows only for those values. Its `$comment`s say the same in
	 * the file; this says it to the reader.
	 */
	let {
		made,
		locale,
		onreveal,
		ondismiss
	}: {
		made: SchemaBreaks & {
			/** Holds the schema file's name. */
			name: string;
			/** Says where it went: beside the data, where the page reads it; the downloads; the Schema tab alone. */
			went: 'beside' | 'downloads' | 'tab';
		};
		locale?: string;
		onreveal: (path: Path, from: Element) => void;
		ondismiss: () => void;
	} = $props();

	const total = $derived(made.breaks.length + made.more);
	/** Says where the schema went; nothing for the Schema tab, which the reader watched it fill. */
	function wentTo() {
		if (made.went === 'beside')
			return t('app.schemaWritten', { name: made.name });
		if (made.went === 'downloads')
			return t('app.schemaDownloaded', { name: made.name });
		return undefined;
	}
	const went = $derived(wentTo());
</script>

<Banner
	tone={total ? 'warn' : 'note'}
	class="schema-made"
>
	{#if went}
		<div>
			{went}
		</div>
	{/if}
	{#if total}
		<div>
			{t('app.schemaBreaks', {
				count: total,
				n: formatCount(total, locale)
			})}
		</div>
		<ul class="breaks">
			{#each made.breaks as b, i (i)}
				<li>
					<button
						class="reveal"
						use:tooltip={t('app.schemaBreakTitle')}
						onclick={(e) => onreveal(b.at, e.currentTarget)}
					>
						<span class="path">{b.path}</span>
					</button>{`: ${b.text}`}
				</li>
			{/each}
			{#if made.more}
				<li>
					{t('app.schemaBreaksMore', {
						count: made.more,
						n: formatCount(made.more, locale)
					})}
				</li>
			{/if}
		</ul>
	{/if}
	{#snippet actions()}
		<button onclick={ondismiss}>
			{t('app.dismiss')}
		</button>
	{/snippet}
</Banner>

<style>
	@layer reset, base, components;
	@layer components {
		.breaks {
			margin: 0.25rem 0 0;
			padding: 0;
			list-style: none;
		}
		.path {
			font-family: var(--font-mono);
		}
		@media (hover: hover) {
			.reveal:hover {
				text-decoration-line: underline;
			}
		}
	}
</style>
