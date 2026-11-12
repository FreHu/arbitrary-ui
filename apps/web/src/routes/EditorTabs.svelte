<!--
	The editor's tabs (data, hints, CSS, labels) and their panels. Every panel stays mounted and in
	layout, only invisible, so each editor keeps its undo history and scroll position.
-->
<script
	lang="ts"
	generics="Id extends string"
>
	import type { Snippet } from 'svelte';

	let {
		tabs,
		value = $bindable(),
		actions,
		panel
	}: {
		tabs: { id: Id; label: string; badge?: string }[];
		value: Id;
		/** Buttons after the tabs, for the open one (save, format). */
		actions?: Snippet;
		panel: Snippet<[Id]>;
	} = $props();

	const uid = $props.id();
	const tabId = (id: Id) => `${uid}-tab-${id}`;
	const panelId = (id: Id) => `${uid}-panel-${id}`;
	const buttons: HTMLButtonElement[] = $state([]);

	/** Arrows, Home and End open the tab they land on; the list is one Tab stop. */
	function onkeydown(e: KeyboardEvent) {
		const n = tabs.length;
		const at = tabs.findIndex((tb) => tb.id === value);
		const to = {
			ArrowRight: (at + 1) % n,
			ArrowLeft: (at - 1 + n) % n,
			Home: 0,
			End: n - 1
		}[e.key];
		if (to === undefined) return;
		e.preventDefault();
		value = tabs[to].id;
		buttons[to]?.focus();
	}
</script>

<div class="flex min-h-0 flex-1 flex-col">
	<!-- A narrow editor scrolls its tabs sideways rather than spilling them over the preview. -->
	<div
		class="flex min-w-0 scrollbar-thin items-center gap-1 overflow-x-auto border-b border-line bg-surface px-2"
	>
		<div
			class="flex shrink-0 gap-1"
			role="tablist"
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
					class="inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap {value
					=== tb.id
						? 'border-accent-solid text-ink'
						: 'border-transparent text-muted hover:text-ink-soft'}"
				>
					{tb.label}
					{#if tb.badge}
						<span
							class="rounded px-1 text-[10px] {tb.badge === '!'
								? 'bg-bad-tint text-bad-ink'
								: 'bg-tint text-ink-soft'}"
						>
							{tb.badge}
						</span>
					{/if}
				</button>
			{/each}
		</div>
		<div class="ml-auto flex shrink-0 items-center whitespace-nowrap">
			{@render actions?.()}
		</div>
	</div>
	<!-- Clipped: an empty tab's sample text mustn't run over the preview. -->
	<div class="relative min-h-0 flex-1 overflow-hidden">
		{#each tabs as tb (tb.id)}
			<!-- The editor inside takes focus, so the panel itself is not a tab stop. -->
			<div
				id={panelId(tb.id)}
				role="tabpanel"
				aria-labelledby={tabId(tb.id)}
				class="absolute inset-0"
				class:invisible={value !== tb.id}
			>
				{@render panel(tb.id)}
			</div>
		{/each}
	</div>
</div>
