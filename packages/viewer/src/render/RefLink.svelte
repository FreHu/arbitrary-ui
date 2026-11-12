<script lang="ts">
	import { tooltip } from './tooltip';
	import IconArrowRight from '~icons/lucide/arrow-right';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { resolveRef } from '@arbitrary-ui/core/infer/refs';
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
	const target = $derived(resolveRef(ref, s.root, s.ids));
	/** A .NET id says nothing (`#3`); the object it names does (`Ann Novak`). */
	const name = $derived(
		s.ids.has(ref)
			? summarize(target.value, undefined, s.format.locale)
			: target.label
	);
	/** Opened in place: the target may sit in a closed section or on another table page. */
	let open = $state(false);
</script>

<span class="au-ref inline-flex items-baseline gap-1.5">
	{#if target.found}
		<button
			class="text-accent hover:underline {s.ids.has(ref)
				? ''
				: 'font-mono text-[0.92em]'}"
			use:tooltip={t(open ? 'value.refClose' : 'value.refOpen', {
				ref: s.ids.has(ref) ? `#${ref}` : ref
			})}
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<IconChevronRight
				class="inline size-3.5 align-[-0.15em] transition-transform {open
					? 'rotate-90'
					: ''}"
				aria-hidden="true"
			/>
			{name}
		</button>
	{:else}
		<span
			class="font-mono text-[0.92em] text-muted"
			use:tooltip={ref}
		>
			<IconArrowRight
				class="inline size-3.5 align-[-0.15em]"
				aria-hidden="true"
			/>
			{target.label}
		</span>
		<span
			class="rounded px-1.5 text-xs {target.external
				? 'bg-tint text-muted'
				: 'bg-bad-tint text-bad-ink'}"
		>
			{target.external ? t('value.refExternal') : t('value.refNotFound')}
		</span>
	{/if}
</span>
{#if open && target.found}
	<!-- data-wide: the field holding an open target takes the whole row (see ObjectView). -->
	<div
		class="mt-1 border-l-2 border-accent-line pl-3"
		data-wide
	>
		<Value
			value={target.value}
			path={target.path ?? path}
			depth={depth + 1}
		/>
	</div>
{/if}
