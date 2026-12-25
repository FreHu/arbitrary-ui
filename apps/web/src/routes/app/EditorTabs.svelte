<!--
	Shows the editor's tabs (data, options, CSS, schema) and their panels. Every panel stays mounted and in
	layout, only invisible, so each editor keeps its undo history and scroll position.
-->
<script
	lang="ts"
	generics="Id extends string"
>
	import type { Snippet } from 'svelte';
	import { tabAfterKey } from '@arbitrary-ui/viewer/render/tab-keys';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';

	let {
		tabs,
		value = $bindable(),
		actions,
		panel
	}: {
		/** Holds each tab; `title` is its tooltip. */
		tabs: { id: Id; label: string; title?: string; badge?: string }[];
		value: Id;
		/** Holds buttons after the tabs, for the open one (save, format). */
		actions?: Snippet;
		panel: Snippet<[Id]>;
	} = $props();

	const uid = $props.id();
	const tabId = (id: Id) => `${uid}-tab-${id}`;
	const panelId = (id: Id) => `${uid}-panel-${id}`;
	const buttons: HTMLButtonElement[] = $state([]);
	/** Holds the room the tabs have: less of it can leave the open one behind their edge. */
	let room = $state(0);
	$effect(() => {
		void room;
		buttons[tabs.findIndex((tb) => tb.id === value)]?.scrollIntoView({
			block: 'nearest',
			inline: 'nearest'
		});
	});

	/** Arrows, Home and End open the tab they land on; the list is one Tab stop. */
	function onkeydown(e: KeyboardEvent) {
		const to = tabAfterKey(
			e.key,
			tabs.findIndex((tb) => tb.id === value),
			tabs.length
		);
		if (to === undefined) return;
		e.preventDefault();
		value = tabs[to].id;
		buttons[to]?.focus();
	}
</script>

<div class="editor-tabs">
	<!-- A narrow editor scrolls its tabs sideways rather than spilling them over the preview. -->
	<div class="bar">
		<div
			class="list"
			role="tablist"
			bind:clientWidth={room}
		>
			{#each tabs as tb, i (tb.id)}
				<button
					bind:this={buttons[i]}
					id={tabId(tb.id)}
					type="button"
					role="tab"
					aria-selected={value === tb.id}
					aria-controls={panelId(tb.id)}
					tabindex={value === tb.id ? 0 : -1}
					onclick={() => (value = tb.id)}
					{onkeydown}
					class="tab editor-tab"
					{@attach tooltip(() => tb.title)}
				>
					{tb.label}
					{#if tb.badge}
						<span class={['badge count', { bad: tb.badge === '!' }]}>
							{tb.badge}
						</span>
					{/if}
				</button>
			{/each}
		</div>
		<div class="actions">
			{@render actions?.()}
		</div>
	</div>
	<!-- Clipped: an empty tab's sample text mustn't run over the preview. -->
	<div class="panels">
		{#each tabs as tb (tb.id)}
			<!-- The editor inside takes focus, so the panel itself is not a tab stop. -->
			<div
				id={panelId(tb.id)}
				role="tabpanel"
				aria-labelledby={tabId(tb.id)}
				class={['panel', { shut: value !== tb.id }]}
			>
				{@render panel(tb.id)}
			</div>
		{/each}
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.editor-tabs {
			display: flex;
			flex: 1;
			flex-direction: column;
			min-height: 0;
		}
		.bar {
			display: flex;
			min-width: 0;
			align-items: center;
			gap: 0.25rem;
			overflow-x: auto;
			padding-inline: 0.5rem;
			border-bottom: 1px solid var(--color-line);
			background-color: var(--color-surface);
		}
		/* Where the bar is too narrow, the tabs scroll and the buttons after them stay on screen. */
		.list {
			display: flex;
			min-width: 0;
			gap: 0.25rem;
			overflow-x: auto;
		}
		.editor-tab {
			display: inline-flex;
			flex-shrink: 0;
			align-items: center;
			gap: 0.375rem;
			padding-block: 0.375rem;
			@media (hover: hover) {
				&:not([aria-selected='true']):hover {
					color: var(--color-ink-soft);
				}
			}
		}
		.count {
			padding-inline: 0.25rem;
			font-size: 10px;
		}
		.actions {
			display: flex;
			flex-shrink: 0;
			align-items: center;
			margin-left: auto;
			white-space: nowrap;
		}
		.panels {
			position: relative;
			flex: 1;
			min-height: 0;
			overflow: hidden;
		}
		.panel {
			position: absolute;
			inset: 0;
			&.shut {
				visibility: hidden;
			}
		}
	}
</style>
