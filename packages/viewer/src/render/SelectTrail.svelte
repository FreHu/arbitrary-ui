<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { pathPattern, type Path } from '@arbitrary-ui/core/infer/aui';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';

	/**
	 * Says which part of the document shows, where the select option names one place
	 * (`$.data.search.nodes`): `$ › data › search › nodes`, each step a button that widens the view to
	 * it, `$` to the whole document. Plain text where the view can't be changed.
	 */
	let {
		path,
		locale,
		onpick
	}: {
		path: Path;
		locale: string | undefined;
		/** Shows the document from the path given, `[]` for all of it; unset, the steps are text. */
		onpick?: (path: Path) => void;
	} = $props();

	const steps = $derived(
		path.map((p, i) => ({
			label:
				typeof p === 'number'
					? t('find.item', { n: formatCount(p + 1, locale) })
					: p,
			at: path.slice(0, i + 1)
		}))
	);
</script>

<nav
	class="au-select au-select-trail note"
	aria-label={t('select.trail')}
>
	<ol>
		<li>
			{#if onpick}
				<button
					class="link"
					title={t('select.everything')}
					onclick={() => onpick([])}
				>
					$
				</button>
			{:else}
				$
			{/if}
		</li>
		{#each steps as step, i (i)}
			<li>
				<span
					class="sep"
					aria-hidden="true"
				>
					›
				</span>
				{#if onpick && i < steps.length - 1}
					<button
						class="link"
						title={t('select.widen', { path: pathPattern(step.at) })}
						onclick={() => onpick(step.at)}
					>
						{step.label}
					</button>
				{:else}
					<span aria-current={i === steps.length - 1 ? 'location' : undefined}>
						{step.label}
					</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	@layer reset, base, components;
	@layer components {
		ol {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0.25rem;
			margin: 0;
			padding: 0;
			list-style: none;
		}
		li {
			display: flex;
			align-items: baseline;
			gap: 0.25rem;
		}
		.sep {
			color: var(--color-muted);
		}
		[aria-current] {
			font-weight: 600;
		}
	}
</style>
