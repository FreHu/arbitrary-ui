<!--
	Says how many of an object's fields the options hide, and opens the list of them: a click on one
	shows it again. An object has no column list to bring them back from, as a table does.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconEye from '~icons/lucide/eye';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from './in-background';
	import { settings } from './context';
	import type { HiddenField } from './hidden-fields';

	let {
		fields,
		onshow
	}: {
		/** Lists the hidden fields: each one's key, and its name as it would show. */
		fields: readonly HiddenField[];
		onshow: (key: string) => void;
	} = $props();

	const s = settings();
	const uid = $props.id();
	let open = $state(false);
	let line = $state<HTMLButtonElement>();

	/** Shows a field again; its button goes with it, so the keys move to the line above the list. */
	async function show(key: string) {
		onshow(key);
		await tick();
		line?.focus();
	}
</script>

<div class="au-hidden-fields hidden-fields">
	<button
		bind:this={line}
		class="line"
		aria-expanded={open}
		aria-controls={uid}
		onclick={() => (open = !open)}
	>
		<IconChevronRight
			class="chevron line-icon"
			aria-hidden="true"
		/>
		{t('value.hiddenFields', {
			n: formatCount(fields.length, s.format.locale),
			count: fields.length
		})}
	</button>
	{#if open}
		<ul id={uid}>
			{#each fields as f (f.key)}
				<li>
					<button
						class="tool-button compact show"
						aria-label={t('value.showField', { field: f.label })}
						data-key={f.key}
						onclick={() => inBackground(show(f.key))}
					>
						<IconEye
							class="icon"
							aria-hidden="true"
						/>
						{f.label}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.hidden-fields {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			/* A line for the reader at the screen: paper can't bring a field back. */
			@media print {
				display: none;
			}
		}
		.line {
			color: inherit;
			cursor: pointer;
			&:hover {
				color: var(--color-ink-soft);
			}
			& :global(.chevron) {
				transition: rotate 0.1s;
			}
			&[aria-expanded='true'] :global(.chevron) {
				rotate: 90deg;
			}
		}
		.show {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
		}
		ul {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem;
			margin-top: 0.25rem;
		}
	}
</style>
