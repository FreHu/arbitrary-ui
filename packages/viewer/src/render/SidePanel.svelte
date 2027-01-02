<!--
	Shows the side panel: the name of the table it's about, the table's columns (shown or not, in an
	order dragged into place), and the settings of the column picked. Preview places it beside the
	document or below it. ✕ closes it.
-->
<script lang="ts">
	import { sumText } from './SumText.svelte';
	import IconX from '~icons/lucide/x';
	import IconGripVertical from '~icons/lucide/grip-vertical';
	import IconPin from '~icons/lucide/pin';
	import IconPanelBottom from '~icons/lucide/panel-bottom';
	import { tooltip } from './tooltip.svelte.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import FieldIcon from './FieldIcon.svelte';
	import ColumnSettings from './table/ColumnSettings.svelte';
	import type { PanelColumn, SidePanel } from './side-panel.svelte';
	import { settingsPanel } from './table/field-panel';
	import { composing } from './typing';

	let { panel }: { panel: SidePanel } = $props();

	const source = $derived(panel.source);
	const columns = $derived(source?.columns?.() ?? []);
	const opened = $derived(source?.settings());
	const settings = $derived(opened && settingsPanel(opened));
	const showAll = $derived(source?.showAll?.());

	/** Holds the column being dragged, and the place it would land. */
	let dragging = $state<{ key: string; to: number }>();

	function drop() {
		const d = dragging;
		dragging = undefined;
		if (d) source?.move?.(d.key, d.to);
	}

	/** Moves a column one place up or down from the keyboard: Alt+↑ and Alt+↓. */
	function step(e: KeyboardEvent, c: PanelColumn, at: number) {
		if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
		e.preventDefault();
		const to = e.key === 'ArrowUp' ? at - 1 : at + 1;
		if (to < 0 || to >= columns.length) return;
		source?.move?.(c.key, to);
		// Keeps the keys on the column as it moves.
		requestAnimationFrame(() =>
			(e.target as HTMLElement)
				.closest('.list')
				?.querySelectorAll<HTMLElement>('.pick')
				[to]?.focus()
		);
	}
</script>

{#if source}
	<!-- Esc anywhere in it closes it, unless the column's settings inside took the key first. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<aside
		class="au-side-panel panel"
		aria-label={t('sidePanel.title', { name: source.title })}
		onkeydown={(e) => {
			if (composing(e) || e.key !== 'Escape') return;
			e.stopPropagation();
			panel.close();
		}}
	>
		<!-- A field has no list of columns: its settings are the panel, under their own title. -->
		{#if columns.length || !settings}
			<header class="head panel-head">
				<span class="panel-title">{source.title}</span>
				<button
					class="tool-button compact"
					aria-label={t('sidePanel.close')}
					onclick={() => panel.close()}
				>
					<IconX
						class="icon"
						aria-hidden="true"
					/>
				</button>
			</header>
		{/if}

		{#if columns.length}
			<section aria-label={t('common.columns')}>
				<div class="section-head">
					<h3 class="section">{t('common.columns')}</h3>
					{#if showAll}
						<button
							class="action show-all"
							onclick={showAll}
						>
							{t('menu.showAllColumns')}
						</button>
					{/if}
				</div>
				<!-- Drag a row by its grip to move the column; Alt+↑ and Alt+↓ move it from the keys. -->
				<ul
					class="list"
					ondragover={(e) => e.preventDefault()}
					ondrop={drop}
				>
					{#each columns as c, at (c.key)}
						<li
							class={[
								'row',
								{
									target:
										dragging && dragging.to === at && dragging.key !== c.key,
									open: settings?.column === c.key
								}
							]}
							ondragenter={() => (dragging &&= { ...dragging, to: at })}
						>
							<div class="line">
								<span
									class="grip"
									draggable={!!source.move}
									role="presentation"
									ondragstart={(e) => {
										e.dataTransfer?.setData('text/plain', c.key);
										dragging = { key: c.key, to: at };
									}}
									ondragend={() => (dragging = undefined)}
								>
									<IconGripVertical
										class="icon"
										aria-hidden="true"
									/>
								</span>
								<input
									type="checkbox"
									class="shown"
									checked={c.shown}
									disabled={c.last}
									aria-label={t('sidePanel.show', { column: c.label })}
									onchange={() => source.toggle?.(c.key)}
								/>
								<button
									class="pick"
									aria-expanded={c.settings
										? settings?.column === c.key
										: undefined}
									aria-disabled={!c.settings}
									onclick={() =>
										!c.settings || settings?.column === c.key
											? source.closeSettings()
											: source.select?.(c.key)}
									onkeydown={(e) => step(e, c, at)}
								>
									{#if c.kind}<FieldIcon kind={c.kind} />{/if}
									<span class="label">{@render sumText(c.label)}</span>
									{#if c.pinned}
										<IconPin
											class="icon pinned"
											aria-label={c.pinned === 'start'
												? t('sidePanel.pinnedStart')
												: t('sidePanel.pinnedEnd')}
										/>
									{/if}
								</button>
								{#if source.toggleDetail}
									<button
										class={['tool-button compact detail', { on: c.detail }]}
										aria-pressed={c.detail}
										aria-label={t('menu.detailField', { field: c.label })}
										{@attach tooltip(() =>
											t('menu.detailField', { field: c.label })
										)}
										onclick={() => source.toggleDetail?.(c.key)}
									>
										<IconPanelBottom
											class="icon"
											aria-hidden="true"
										/>
									</button>
								{/if}
							</div>
							{#if settings?.column === c.key}
								<!-- Its settings open under its line: the row clicked is the row that opens. -->
								<ColumnSettings
									panel={settings}
									nested
									onclose={() => source.closeSettings()}
								/>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<!-- A field's settings, or a column the list doesn't hold: the panel is theirs. -->
		{#if settings && !columns.some((c) => c.key === settings.column)}
			<ColumnSettings
				panel={settings}
				onclose={() => source.closeSettings()}
			/>
		{/if}
	</aside>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.au-side-panel {
			display: flex;
			flex-direction: column;
			min-height: 0;
			overflow-y: auto;
		}
		.head {
			z-index: 2;
		}
		.section {
			margin: 0;
			padding: 0.5rem 0.75rem 0.25rem;
			color: var(--color-muted);
			font-size: var(--text-xs);
			font-weight: 600;
			text-transform: uppercase;
			letter-spacing: 0.04em;
		}
		.section-head {
			display: flex;
			align-items: baseline;
			justify-content: space-between;
			padding-right: 0.75rem;
		}
		.show-all {
			font-size: var(--text-xs);
		}
		.detail {
			flex: none;
			color: var(--color-muted);
			&.on {
				color: var(--color-accent);
			}
		}
		.list {
			margin: 0;
			padding: 0 0.25rem 0.5rem;
			list-style: none;
			border-bottom: 1px solid var(--color-line-faint);
		}
		.row {
			border-top: 2px solid transparent;
			border-radius: var(--radius-md);
			&.target {
				border-top-color: var(--color-accent);
			}
			/* Open: its line and its settings read as one block. */
			&.open {
				margin-block: 0.25rem;
				border: 1px solid var(--color-accent-line);
				& > .line {
					border-radius: var(--radius-md) var(--radius-md) 0 0;
					background-color: var(--color-accent-soft);
				}
			}
		}
		.line {
			display: flex;
			align-items: center;
			gap: 0.25rem;
		}
		.grip {
			display: flex;
			padding: 0.125rem;
			color: var(--color-muted);
			cursor: grab;
		}
		.grip :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		/* 16px with 4px clear around it: the 24px target WCAG 2.2 asks for. */
		.shown {
			flex: none;
			width: 1rem;
			height: 1rem;
			margin: 0.25rem;
		}
		.pick {
			display: flex;
			flex: 1;
			min-width: 0;
			align-items: center;
			gap: 0.375rem;
			padding: 0.25rem 0.375rem;
			border-radius: var(--radius-md);
			text-align: start;
			/* Nothing to open: Alt+↑ and Alt+↓ still move the column from here. */
			&[aria-disabled='true'] {
				cursor: default;
			}
		}
		.label {
			flex: 1;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.pick :global(.pinned) {
			width: 0.75rem;
			height: 0.75rem;
			color: var(--color-muted);
		}
		/* Under a finger: a column's line is 44px high, its controls larger. After what it overrides. */
		@media (pointer: coarse) {
			.pick {
				min-height: 2.75rem;
			}
			.shown {
				width: 1.5rem;
				height: 1.5rem;
			}
		}
	}
</style>
