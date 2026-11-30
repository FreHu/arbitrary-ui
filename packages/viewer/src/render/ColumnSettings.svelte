<!--
	Shows a column's settings beside the table: its name, how its values read, its part in the table.
	It stays open while you click in it or in the table; ✕ or Esc closes it, and opening another column's
	settings switches it. Its lines are the same items the column menu's builders make, laid out as
	fields: a group is a field that opens in place, showing what it is set to while closed.
-->
<script
	lang="ts"
	module
>
	import { SvelteSet } from 'svelte/reactivity';

	/** Holds the groups open in any panel, by key: they stay open across columns and panels. */
	const openGroups = new SvelteSet<string>();
	/** Closes the panel open now: one panel at a time across every table. */
	let closeOpen: (() => void) | undefined;
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import IconX from '~icons/lucide/x';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconCheck from '~icons/lucide/check';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { FieldKind } from './field-kinds';
	import FieldIcon from './FieldIcon.svelte';
	import type { MenuItem, MenuOption } from './menu';

	let {
		panel,
		onclose
	}: {
		panel: {
			column: string;
			title: string;
			/** Says what its settings apply to: "In every item of Orders". */
			subtitle?: string;
			kind: FieldKind | undefined;
			/** Renames the column (the `label` option); unset where nothing can save it. */
			label?: { value: string; set: (text: string) => void };
			/** Says what the column means (the `description` option); unset where nothing can save it. */
			description?: { value: string; set: (text: string) => void };
			sections: { heading: string; items: MenuItem[] }[];
		};
		onclose: () => void;
	} = $props();

	let aside = $state<HTMLElement>();

	onMount(() => {
		const close = untrack(() => onclose);
		closeOpen?.();
		closeOpen = close;
		aside?.showPopover();
		// Esc anywhere in it closes it; on the element itself, as a panel takes no click of its own.
		const escape = (e: KeyboardEvent) => {
			if (e.key !== 'Escape') return;
			e.stopPropagation();
			close();
		};
		aside?.addEventListener('keydown', escape);
		aside?.querySelector<HTMLElement>('.close')?.focus();
		return () => {
			aside?.removeEventListener('keydown', escape);
			if (closeOpen === close) closeOpen = undefined;
		};
	});

	/** Says what a group is set to while closed: its ticked line with its preview, or each row's pick. */
	function summary(items: MenuItem[]): { choice: string; preview?: string } {
		const ticked = items.find(
			(i): i is Extract<MenuItem, { onclick: () => void }> =>
				'onclick' in i && !!i.checked
		);
		if (ticked) return { choice: ticked.label, preview: ticked.note };
		// A row's first choice is its default (Auto, None, Units): only what was changed is said.
		const picks = items.flatMap((i) =>
			'options' in i
				? i.options
						// Toggles (bold, italic) have no default: each one on is said.
						.filter((o, at) => o.checked && (at > 0 || o.keepOpen))
						.map((o) => `${i.label} ${o.label}`)
				: []
		);
		return { choice: picks.join(' · ') || t('columnSettings.unchanged') };
	}

	/** Keeps a typed text on Enter or on leaving the field, unless it's unchanged. */
	function keep(
		field: HTMLInputElement | HTMLTextAreaElement,
		was: string,
		set: (text: string) => void
	) {
		if (field.value.trim() !== was) set(field.value.trim());
	}
</script>

<aside
	bind:this={aside}
	popover="manual"
	class="au-column-settings popup"
	aria-label={t('columnSettings.title', { column: panel.title })}
>
	<header class="head">
		{#if panel.kind}
			<FieldIcon kind={panel.kind} />
		{/if}
		<span class="title">
			{panel.title}
			{#if panel.subtitle}<span class="subtitle">{panel.subtitle}</span>{/if}
		</span>
		<button
			class="tool-button compact close"
			aria-label={t('columnSettings.close')}
			onclick={onclose}
		>
			<IconX
				class="icon"
				aria-hidden="true"
			/>
		</button>
	</header>

	{#if panel.label || panel.description}
		<section>
			<h3 class="section">{t('columnSettings.name')}</h3>
			{#if panel.label}
				{@const label = panel.label}
				<label class="row">
					<span class="row-label">{t('columnSettings.label')}</span>
					{#key panel.column}
						<input
							class="form-control text"
							value={label.value}
							onkeydown={(e) => {
								if (e.key === 'Enter')
									keep(e.currentTarget, label.value, label.set);
							}}
							onblur={(e) => keep(e.currentTarget, label.value, label.set)}
						/>
					{/key}
				</label>
			{/if}
			{#if panel.description}
				{@const description = panel.description}
				<label class="row column">
					<span class="row-label">{t('columnSettings.description')}</span>
					{#key panel.column}
						<textarea
							class="form-control text"
							rows="2"
							placeholder={t('columnSettings.descriptionPlaceholder')}
							value={description.value}
							onkeydown={(e) => {
								if (e.key === 'Enter' && !e.shiftKey) {
									e.preventDefault();
									keep(e.currentTarget, description.value, description.set);
								}
							}}
							onblur={(e) =>
								keep(e.currentTarget, description.value, description.set)}
						></textarea>
					{/key}
				</label>
			{/if}
		</section>
	{/if}

	{#each panel.sections as section (section.heading)}
		<section>
			<h3 class="section">{section.heading}</h3>
			{#each section.items as item, i (i)}
				{@render line(item, false)}
			{/each}
		</section>
	{/each}
</aside>

{#snippet line(item: MenuItem, inGroup: boolean)}
	{#if 'group' in item}
		{@const s = summary(item.items)}
		{@const open = openGroups.has(item.key)}
		<div class="field">
			<button
				class="summary"
				aria-expanded={open}
				onclick={() =>
					open ? openGroups.delete(item.key) : openGroups.add(item.key)}
			>
				<span
					class="chevron"
					class:open
				>
					<IconChevronRight
						class="icon"
						aria-hidden="true"
					/>
				</span>
				<span class="name">{item.group}</span>
				<span class="choice">{s.choice}</span>
				{#if s.preview}
					<span class="preview">{s.preview}</span>
				{/if}
			</button>
			{#if open}
				<div class="choices">
					{#each item.items as sub, j (j)}
						{@render line(sub, true)}
					{/each}
				</div>
			{/if}
		</div>
	{:else if 'separator' in item}
		<hr class="divider" />
	{:else if 'heading' in item}
		<div class="section">{item.heading}</div>
	{:else if 'options' in item}
		<div class="row">
			<span class="row-label">{item.label}</span>
			<span class="picks">
				{#each item.options as o (o.label)}
					{@render pick(o)}
				{/each}
				{#if item.input}
					{@const input = item.input}
					<input
						class="form-control number"
						inputmode="decimal"
						aria-label={input.label}
						title={input.title}
						placeholder={input.placeholder}
						value={input.value}
						onkeydown={(e) => {
							if (e.key === 'Enter') input.onchange(e.currentTarget.value);
						}}
						onchange={(e) => input.onchange(e.currentTarget.value)}
					/>
				{/if}
			</span>
			{#if item.note}
				<span class="note">{item.note}</span>
			{/if}
		</div>
	{:else if 'onclick' in item}
		<!-- One choice of a group, drawn with its preview; outside a group, a switch of its own. -->
		<button
			class="choice-line"
			class:switch={!inGroup}
			aria-pressed={!!item.checked}
			aria-label={item.label}
			disabled={item.disabled}
			onclick={item.onclick}
		>
			<span class="tick">
				{#if item.checked}
					<IconCheck
						class="icon"
						aria-hidden="true"
					/>
				{/if}
			</span>
			<span class="label">{item.label}</span>
			{#if item.note}
				<span class="out">{item.note}</span>
			{/if}
		</button>
	{/if}
{/snippet}

{#snippet pick(o: MenuOption)}
	<button
		class="pick"
		aria-pressed={!!o.checked}
		title={o.title}
		disabled={o.disabled}
		onclick={o.onclick}
	>
		{o.label}
	</button>
{/snippet}

<style>
	@layer reset, base, components;
	@layer components {
		.au-column-settings {
			inset: 0.75rem 0.75rem auto auto;
			width: min(22rem, calc(100vw - 1.5rem));
			max-height: calc(100dvh - 1.5rem);
			margin: 0;
			padding: 0 0 0.5rem;
			overflow-y: auto;
			color: var(--color-ink);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			/* On a phone, a sheet along the bottom edge. */
			@media (width < 640px) {
				inset: auto 0 0 0;
				width: auto;
				max-height: 60dvh;
				border-radius: var(--radius-lg) var(--radius-lg) 0 0;
			}
		}
		.head {
			position: sticky;
			top: 0;
			z-index: 1;
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.5rem 0.5rem 0.5rem 0.75rem;
			border-bottom: 1px solid var(--color-line-faint);
			background-color: var(--color-surface);
		}
		.title {
			flex: 1;
			min-width: 0;
			overflow: hidden;
			font-weight: 600;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.subtitle {
			display: block;
			overflow: hidden;
			color: var(--color-muted);
			font-size: var(--text-xs, 0.75rem);
			font-weight: 400;
			text-overflow: ellipsis;
		}
		.section {
			margin: 0;
			padding: 0.5rem 0.75rem 0.25rem;
			color: var(--color-muted);
			font-size: var(--text-xs, 0.75rem);
			font-weight: 600;
		}
		.field {
			border-top: 1px solid var(--color-line-faint);
		}
		.summary {
			display: grid;
			/* The choice in full; the preview takes what is left, cut at its end. */
			grid-template-columns: 1rem 5.5rem max-content minmax(0, 1fr);
			align-items: center;
			gap: 0.5rem;
			width: 100%;
			padding: 0.375rem 0.75rem;
			text-align: start;
			&:hover {
				background-color: var(--color-tint);
			}
			&[aria-expanded='true'] {
				background-color: var(--color-accent-soft);
			}
		}
		.chevron {
			display: inline-flex;
			transition: rotate 0.1s;
			&.open {
				rotate: 90deg;
			}
		}
		.name {
			color: var(--color-muted);
		}
		.choice {
			min-width: 0;
			overflow: hidden;
			font-weight: 500;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.preview,
		.out {
			max-width: 12rem;
			justify-self: end;
			overflow: hidden;
			color: var(--color-muted);
			font-family: var(--font-mono);
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		/* In a closed field, no wider than what the choice leaves. */
		.preview {
			max-width: 100%;
		}
		.choices {
			padding: 0.25rem 0.5rem 0.5rem;
		}
		.choice-line {
			display: grid;
			grid-template-columns: 1rem auto 1fr;
			align-items: center;
			gap: 0.5rem;
			width: 100%;
			padding: 0.25rem 0.375rem;
			border-radius: var(--radius-sm);
			text-align: start;
			& .out {
				justify-self: end;
			}
			&:hover:not(:disabled) {
				background-color: var(--color-tint);
			}
			&[aria-pressed='true'] {
				background-color: var(--color-accent-soft);
			}
			&:disabled {
				color: var(--color-faint);
			}
			&.switch {
				padding-inline: 0.75rem;
				border-radius: 0;
			}
		}
		.tick {
			color: var(--color-accent);
		}
		.row {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.375rem 0.5rem;
			padding: 0.25rem 0.75rem;
			&.column {
				flex-direction: column;
				align-items: stretch;
			}
		}
		.choices .row {
			padding-inline: 0.375rem;
		}
		.row-label {
			min-width: 5.5rem;
			color: var(--color-muted);
		}
		.picks {
			display: inline-flex;
			flex-wrap: wrap;
			gap: 0.25rem;
		}
		.pick {
			padding: 0.125rem 0.5rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-sm);
			&[aria-pressed='true'] {
				border-color: var(--color-accent-line);
				background-color: var(--color-accent-soft);
				color: var(--color-accent);
				font-weight: 500;
			}
			&:disabled {
				color: var(--color-faint);
			}
		}
		.note {
			flex-basis: 100%;
			color: var(--color-muted);
			font-size: var(--text-xs, 0.75rem);
		}
		.text {
			flex: 1;
			min-width: 0;
		}
		.number {
			width: 7rem;
		}
		.divider {
			margin: 0.25rem 0;
			border: 0;
			border-top: 1px solid var(--color-line-faint);
		}
	}
</style>
