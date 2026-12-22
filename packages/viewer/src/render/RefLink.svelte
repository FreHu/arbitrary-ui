<script lang="ts">
	import { tooltip } from './tooltip.svelte.ts';
	import IconArrowRight from '~icons/lucide/arrow-right';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { idLabel } from '@arbitrary-ui/core/infer/schema/refs';
	import { resolveAnyRef } from './ref-files.svelte';
	import { summarize } from '@arbitrary-ui/core/infer/shape';
	import { settings } from './context';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Value from './Value.svelte';

	let {
		ref,
		path = [],
		depth = 0
	}: { ref: string; path?: Path; depth?: number } = $props();

	const s = settings();
	const target = $derived(resolveAnyRef(ref, s.root, s.ids, s.localFile));
	/** A .NET id says nothing (`#3`); the object it names does (`Ann Novak`). */
	const name = $derived(
		s.ids.has(ref)
			? summarize(target.value, undefined, s.format.locale)
			: target.label
	);
	/** Marks it opened in place: the target may sit in a closed section or on another table page. */
	let open = $state(false);
</script>

<span class="au-ref ref">
	{#if target.found}
		<button
			class={['link', !s.ids.has(ref) && 'path']}
			{@attach tooltip(() =>
				t(open ? 'value.refClose' : 'value.refOpen', {
					ref: s.ids.has(ref) ? idLabel(ref) : ref
				})
			)}
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<IconChevronRight
				class="chevron icon {open ? 'open' : ''}"
				aria-hidden="true"
			/>
			{name}
		</button>
	{:else}
		<span
			class="path missing"
			{@attach tooltip(() => (target.label === ref ? undefined : ref))}
		>
			<IconArrowRight
				class="icon"
				aria-hidden="true"
			/>
			{target.label}
		</span>
		<span class="badge state {target.external ? 'external' : 'bad'}">
			{target.external ? t('value.refExternal') : t('value.refNotFound')}
		</span>
	{/if}
</span>
{#if open && target.found}
	<!-- data-wide: the field holding an open target takes the whole row (see ObjectView). -->
	<div
		class="target"
		data-wide
	>
		<Value
			value={target.value}
			path={target.path ?? path}
			depth={depth + 1}
		/>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.ref {
			display: inline-flex;
			align-items: baseline;
			gap: 0.375rem;
		}
		.path {
			font-family: var(--font-mono);
			font-size: 0.92em;
			line-height: 1;
		}
		.missing {
			color: var(--color-muted);
		}
		.ref :global(.icon) {
			display: inline;
			width: 1em;
			height: 1em;
			vertical-align: calc(0.5cap - 0.5em);
		}
		.external {
			color: var(--color-muted);
		}
		.target {
			margin-top: 0.25rem;
			padding-inline-start: 0.75rem;
			border-inline-start: 2px solid var(--color-accent-line);
		}
	}
</style>
