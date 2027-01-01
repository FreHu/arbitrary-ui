<!--
	Shows the forms a schema's `oneOf` offers an object, as tabs: the one it takes open, the others there
	to show what else it could be, not to open. A value that takes none or several has none open,
	and a note says so (the schema check flags it too).
-->
<script lang="ts">
	import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tabAfterKey } from './tab-keys';
	import { type Path } from '@arbitrary-ui/core/infer/aui';
	import { fieldLabels } from './field-label';
	import { settings } from './context';
	import type { VariantAt } from './schema-index';
	import { tooltip } from './tooltip.svelte.ts';
	import { branchNames, isUnnamed, openBranch } from './variants';

	let {
		variant,
		path,
		panel,
		tabId
	}: {
		variant: VariantAt;
		path: Path;
		/** Holds the id of the element that shows the open form's fields. */
		panel: string;
		/** Gives the id of the tab at a position, so the panel can name the open one. */
		tabId: (i: number) => string;
	} = $props();

	const s = settings();
	const names = $derived(branchNames(s, path, variant.branches));
	const open = $derived(openBranch(variant));
	const noForm = $props.id();
	const tabs: HTMLElement[] = $state([]);
	/** Holds where Tab lands in the list: the open form, else the first. */
	let focused = $state<number>();
	const stop = $derived(focused ?? open ?? 0);

	const quoted = (value: string) => t('common.quoted', { value });

	/** Names a form's fields. */
	function fieldsOf(fields: readonly string[]) {
		const labelOf = fieldLabels(s, fields);
		return fields.map((f) => labelOf([...path, f]));
	}

	/**
	 * Describes, on hover or focus, what the form is, and says of one that isn't open why it is there. A form
	 * the schema neither names nor describes is told by its fields.
	 */
	function describe(i: number): string | undefined {
		const b = variant.branches[i];
		const lines = [b.description];
		if (i !== open) {
			const other = open === undefined ? 'no' : 'yes';
			lines.push(
				!b.description && b.fields.length && isUnnamed(variant.branches, i)
					? t('variants.otherFormFields', {
							other,
							fields: listOf(fieldsOf(b.fields), 'conjunction')
						})
					: t('variants.otherForm', { other })
			);
		}
		return lines.filter(Boolean).join('\n') || undefined;
	}

	/** Arrows move along the tabs, the ones not open too, so each can say what it is. */
	function onkeydown(e: KeyboardEvent) {
		const to = tabAfterKey(e, stop, names.length);
		if (to === undefined) return;
		e.preventDefault();
		focused = to;
		tabs[to]?.focus();
	}
</script>

<div class="au-variants variants">
	<div class="row">
		<div
			class="tabs"
			role="tablist"
			aria-label={t('variants.label')}
			aria-describedby={open === undefined ? noForm : undefined}
		>
			{#each names as name, i (i)}
				<button
					bind:this={tabs[i]}
					id={tabId(i)}
					type="button"
					role="tab"
					class={['au-variant tab variant', { 'au-variant-open': i === open }]}
					aria-selected={i === open}
					aria-disabled={i !== open}
					aria-controls={i === open ? panel : undefined}
					tabindex={i === stop ? 0 : -1}
					{@attach tooltip(() => describe(i))}
					onfocus={() => (focused = i)}
					{onkeydown}
				>
					{name}
				</button>
			{/each}
		</div>
		{#if open === undefined}
			<span
				id={noForm}
				class="au-variant-none none error-note"
			>
				{variant.matched.length
					? t('variants.several', {
							forms: listOf(
								variant.matched.map((i) => quoted(names[i])),
								'conjunction'
							)
						})
					: t('variants.none')}
			</span>
		{/if}
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.variants {
			margin-bottom: 0.5rem;
		}
		/* The note goes after the last tab, or under the tabs where the row has no room for it. */
		.row,
		.tabs {
			display: flex;
			flex-wrap: wrap;
			column-gap: 0.25rem;
		}
		.row {
			align-items: center;
			border-bottom: 1px solid var(--color-line);
		}
		/* Over the line under the tabs. The forms the value doesn't take are there to read, not to press. */
		.variant {
			margin-bottom: -1px;
		}
		/* As far in as a tab's own text. */
		.none {
			padding: 0.25rem 0.75rem;
		}
	}
</style>
