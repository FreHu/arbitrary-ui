<!--
	The forms a schema's `oneOf` offers an object, as tabs: the one it takes open, the others there
	to show what else it could be, not to open. A value that takes none or several has none open,
	and a line says so (the schema check flags it too).
-->
<script lang="ts">
	import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { hintAt, settings } from './context';
	import type { VariantAt } from './schema-index';
	import { tooltip } from './tooltip';
	import { branchNames, openBranch } from './variants';

	let {
		variant,
		path,
		panel,
		tabId
	}: {
		variant: VariantAt;
		path: Path;
		/** The id of the element that shows the open form's fields. */
		panel: string;
		/** The id of the tab at a position, so the panel can name the open one. */
		tabId: (i: number) => string;
	} = $props();

	const s = settings();
	const names = $derived(branchNames(s, path, variant.branches));
	const open = $derived(openBranch(variant));
	const tabs: HTMLElement[] = $state([]);
	/** Where Tab lands in the list: the open form, else the first. */
	let focused = $state<number>();
	const stop = $derived(focused ?? open ?? 0);

	const quoted = (value: string) => t('schemaError.quoted', { value });

	/** On hover or focus: what the form is, and for one the value doesn't take, the fields it would have. */
	function describe(i: number): string | undefined {
		const b = variant.branches[i];
		const lines = [b.description];
		if (i !== open) {
			const fields = b.fields.map((f) =>
				keyLabel(f, s.format, hintAt(s, [...path, f])?.label)
			);
			lines.push(
				fields.length
					? t('variants.otherFormFields', {
							fields: listOf(fields, 'conjunction')
						})
					: t('variants.otherForm')
			);
		}
		return lines.filter(Boolean).join('\n') || undefined;
	}

	/** Arrows move along the tabs, the ones not open too, so each can say what it is. */
	function onkeydown(e: KeyboardEvent) {
		const n = names.length;
		const at = stop;
		const to = {
			ArrowRight: (at + 1) % n,
			ArrowLeft: (at - 1 + n) % n,
			Home: 0,
			End: n - 1
		}[e.key];
		if (to === undefined) return;
		e.preventDefault();
		focused = to;
		tabs[to]?.focus();
	}
</script>

<div class="au-variants mb-2">
	<div
		class="flex flex-wrap gap-x-1 border-b border-line"
		role="tablist"
		aria-label={t('variants.label')}
	>
		{#each names as name, i (i)}
			<button
				bind:this={tabs[i]}
				id={tabId(i)}
				type="button"
				role="tab"
				class="au-variant -mb-px border-b-2 px-2.5 py-1 text-xs font-medium whitespace-nowrap {i
				=== open
					? 'border-accent-solid text-ink'
					: 'cursor-default border-transparent text-muted'}"
				class:au-variant-open={i === open}
				aria-selected={i === open}
				aria-disabled={i !== open}
				aria-controls={i === open ? panel : undefined}
				tabindex={i === stop ? 0 : -1}
				use:tooltip={describe(i)}
				onfocus={() => (focused = i)}
				{onkeydown}
			>
				{name}
			</button>
		{/each}
	</div>
	{#if open === undefined}
		<p class="au-variant-none mt-1 text-xs text-bad">
			{variant.matched.length
				? t('variants.several', {
						forms: listOf(
							variant.matched.map((i) => quoted(names[i])),
							'conjunction'
						)
					})
				: t('variants.none')}
		</p>
	{/if}
</div>
