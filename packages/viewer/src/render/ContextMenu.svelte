<script lang="ts">
	import { tooltip } from './tooltip';
	import type { MenuItem } from './menu';
	import IconCheck from '~icons/lucide/check';
	import { floating } from './floating';
	import { focusedNear } from './shadow';

	let {
		x,
		y,
		items,
		onclose,
		anchor,
		label
	}: {
		x: number;
		y: number;
		items: MenuItem[];
		onclose: () => void;
		/** The button that opened it, for a menu a button toggles (see floating). */
		anchor?: HTMLElement;
		/** What the menu is, where no title item names it. */
		label?: string;
	} = $props();

	/** What the arrow keys walk, and the first of it takes the keyboard on opening. */
	const ITEM = '[role^="menuitem"]:not(:disabled)';

	function onkeydown(e: KeyboardEvent & { currentTarget: HTMLElement }) {
		// The menu from the event: Esc has already closed it and unbound any reference.
		const list = [...e.currentTarget.querySelectorAll<HTMLElement>(ITEM)];
		const i = list.findIndex((b) => b === focusedNear(b));
		if (e.key === 'Escape') onclose();
		// Left/right walk a row of choices; up/down walk everything, rows included.
		else if (e.key === 'ArrowDown' || e.key === 'ArrowRight')
			list[(i + 1) % list.length]?.focus();
		else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft')
			list[(i - 1 + list.length) % list.length]?.focus();
		else if (e.key === 'Home') list[0]?.focus();
		else if (e.key === 'End') list.at(-1)?.focus();
		else if (e.key !== 'Tab') return;
		if (e.key === 'Tab') onclose();
		e.preventDefault();
	}
</script>

<div
	role="menu"
	aria-label={label}
	tabindex="-1"
	{onkeydown}
	oncontextmenu={(e) => e.preventDefault()}
	use:floating={{
		x,
		y,
		onclose,
		anchor,
		focus: ITEM
	}}
	class="au-menu fixed z-50 grid max-h-[min(70vh,28rem)] max-w-[min(27rem,calc(100vw-1rem))] min-w-44 grid-cols-[max-content_minmax(0,1fr)] content-start overflow-y-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg *:col-span-2"
>
	{#each items as item, i (i)}
		{#if 'separator' in item}
			<div
				class="my-1 border-t border-line-faint"
				role="separator"
			></div>
		{:else if 'heading' in item}
			<div
				class="px-3 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted uppercase"
			>
				{item.heading}
			</div>
		{:else if 'title' in item}
			<div
				class="mb-1 flex items-center gap-2 border-b border-line-faint px-3 pt-1 pb-2"
			>
				<span class="min-w-0 flex-1 truncate font-semibold text-ink">
					{item.title}
				</span>
				<!-- Icons only: the tooltip and the accessible name say what each does. -->
				{#each item.actions ?? [] as o (o.label)}
					<button
						role="menuitemcheckbox"
						aria-checked={!!o.checked}
						aria-label={o.label}
						use:tooltip={o.title ?? o.label}
						disabled={o.disabled}
						onclick={() => {
							o.onclick();
							onclose();
						}}
						class="grid size-7 shrink-0 place-items-center rounded-md border outline-none disabled:opacity-40 {o.checked
							? 'border-accent-line bg-accent-soft text-accent'
							: 'border-line text-ink-soft hover:bg-tint focus-visible:bg-tint'}"
					>
						{#if o.icon}
							<o.icon
								class="size-3.5"
								aria-hidden="true"
							/>
						{/if}
					</button>
				{/each}
			</div>
		{:else if 'options' in item}
			<!-- Labels share one column, as wide as the longest in this language. -->
			<div
				class="grid grid-cols-subgrid items-baseline gap-x-2 px-3 py-1"
				role="group"
				aria-label={item.label}
			>
				<span class="text-xs text-muted">{item.label}</span>
				<div class="flex min-w-0 flex-wrap gap-1">
					{#each item.options as o (o.label)}
						<button
							role="menuitemradio"
							aria-checked={!!o.checked}
							disabled={o.disabled}
							use:tooltip={o.title}
							onclick={() => {
								o.onclick();
								onclose();
							}}
							class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 whitespace-nowrap outline-none disabled:opacity-40 {o.checked
								? 'border-accent-line bg-accent-soft text-accent'
								: 'border-line text-ink-soft hover:bg-tint focus-visible:bg-tint'}"
						>
							{#if o.icon}
								<o.icon
									class="size-3.5 shrink-0"
									aria-hidden="true"
								/>
							{/if}
							<!-- The button's baseline, which the row's label lines up with: an icon first
							     would lend it the icon's bottom edge instead. -->
							<span class="self-baseline">{o.label}</span>
						</button>
					{/each}
					{#if item.note}
						<span class="au-menu-note basis-full text-xs text-muted">
							{item.note}
						</span>
					{/if}
				</div>
			</div>
		{:else}
			<button
				role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
				aria-checked={item.checked}
				disabled={item.disabled}
				onclick={() => {
					item.onclick();
					if (!item.keepOpen) onclose();
				}}
				class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ink-soft outline-none hover:bg-tint focus-visible:bg-tint disabled:text-faint disabled:hover:bg-transparent"
			>
				{#if item.checked !== undefined}
					<span
						class="w-3 shrink-0 text-accent"
						aria-hidden="true"
					>
						{#if item.checked}<IconCheck class="size-3" />{/if}
					</span>
				{/if}
				<span class="truncate">{item.label}</span>
			</button>
		{/if}
	{/each}
</div>
