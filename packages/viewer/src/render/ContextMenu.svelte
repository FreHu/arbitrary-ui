<script lang="ts">
	import { sumText } from './SumText.svelte';
	import { tooltip } from './tooltip.svelte.ts';
	import { menuKey, type MenuItem } from './menu';
	import IconCheck from '~icons/lucide/check';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import { floating } from './floating';
	import FieldIcon from './FieldIcon.svelte';
	import { composing } from './typing';

	let {
		x,
		y,
		items,
		onclose,
		anchor,
		align,
		focusItself = false,
		label
	}: {
		x: number;
		y: number;
		items: MenuItem[];
		onclose: () => void;
		/** Holds the button that opened it, for a menu a button toggles (see floating). */
		anchor?: HTMLElement;
		/** Says which part of it goes at x (see floating). */
		align?: 'start' | 'center' | 'end';
		/** The menu takes the keyboard, not its first item: Enter chooses nothing until an arrow moves (see floating). */
		focusItself?: boolean;
		/** Says what the menu is, where no title item names it. */
		label?: string;
	} = $props();

	/** Matches what the arrow keys walk, and the first of it takes the keyboard on opening from it. */
	const ITEM = '[role^="menuitem"]:not(:disabled)';

	/** Holds where the keyboard starts: the chosen one of a choice, else the first item. */
	const start = () =>
		items.some((i) => 'radio' in i && i.radio && i.checked)
			? '.item[role="menuitemradio"][aria-checked="true"]'
			: ITEM;

	/** Holds the groups opened in place: an accordion, not a submenu, so a phone has no levels to fly out. */
	let expanded = $state<string[]>([]);
	const isOpen = (key: string) => expanded.includes(key);
	const toggle = (key: string) => {
		expanded = isOpen(key)
			? expanded.filter((k) => k !== key)
			: [...expanded, key];
	};

	type Line = { item: MenuItem; depth: number };
	type LabelItem = Extract<MenuItem, { onclick: () => void }>;
	function lines(list: MenuItem[], depth = 0): Line[] {
		return list.flatMap((item) =>
			'group' in item
				? [
						{ item, depth },
						...(isOpen(item.key) ? lines(item.items, depth + 1) : [])
					]
				: [{ item, depth }]
		);
	}

	/** Names what a line is to a screen reader: a command, a toggle or one of a choice. */
	function roleOf({ checked, radio }: LabelItem) {
		if (checked === undefined) return 'menuitem';
		return radio ? 'menuitemradio' : 'menuitemcheckbox';
	}

	/** Runs an item, then closes the menu unless the item keeps it open. */
	function pick(item: LabelItem) {
		item.onclick();
		if (!item.keepOpen) onclose();
	}

	/**
	 * Arrows walk every item, a row of choices included; an item's own key picks it (see numbered); Esc
	 * and Tab close.
	 */
	function onkeydown(e: KeyboardEvent & { currentTarget: HTMLElement }) {
		if (composing(e)) return;
		if (menuKey(e, ITEM, true)) return;
		if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
			const keyed = lines(items).find(
				({ item }) =>
					'onclick' in item
					&& !item.disabled
					&& item.key?.toLowerCase() === e.key.toLowerCase()
			)?.item as LabelItem | undefined;
			if (keyed) {
				e.preventDefault();
				pick(keyed);
				return;
			}
		}
		if (e.key !== 'Escape' && e.key !== 'Tab') return;
		onclose();
		e.preventDefault();
	}
</script>

<div
	role="menu"
	aria-label={label}
	tabindex="-1"
	{onkeydown}
	oncontextmenu={(e) => e.preventDefault()}
	{@attach floating(() => ({
		x,
		y,
		onclose,
		anchor,
		align,
		focus: start(),
		focusOnlyFromKeyboard: true,
		focusItself
	}))}
	class="au-menu popup menu"
>
	{#snippet labelItem(item: LabelItem, depth: number)}
		<button
			role={roleOf(item)}
			aria-checked={item.checked}
			aria-keyshortcuts={item.shortcut ?? item.key}
			disabled={item.disabled}
			onclick={() => pick(item)}
			class="menu-item item"
			style:--depth={depth}
		>
			{#if item.checked !== undefined || item.aligned}
				<span
					class="check"
					aria-hidden="true"
				>
					{#if item.checked}<IconCheck class="check-icon" />{/if}
				</span>
			{/if}
			{#if item.mark}
				<span
					class="item-mark"
					aria-hidden="true"
					{@attach tooltip(() => item.mark?.label)}
				>
					<item.mark.icon
						class="icon"
						aria-hidden="true"
					/>
				</span>
			{/if}
			{#if item.icon}
				<item.icon
					class="icon item-icon"
					aria-hidden="true"
				/>
			{/if}
			{#if item.description}
				<span class="item-words">
					<span class="item-label">{@render sumText(item.label)}</span>
					<span class="item-description small-note">{item.description}</span>
				</span>
			{:else}
				<span class="item-label">{@render sumText(item.label)}</span>
			{/if}
			{#if item.note}<span class="item-note">{item.note}</span>{/if}
			{#if item.shortcut ?? item.key}
				<!-- aria-keyshortcuts names the key to a screen reader: not again in the label. -->
				<kbd
					class="item-shortcut key-cap keys-only"
					aria-hidden="true"
				>
					{item.shortcut ?? item.key}
				</kbd>
			{/if}
		</button>
	{/snippet}
	{#each lines(items) as { item, depth }, i (i)}
		{#if 'group' in item}
			<button
				role="menuitem"
				aria-expanded={isOpen(item.key)}
				onclick={() => toggle(item.key)}
				class="menu-item item group"
				style:--depth={depth}
			>
				<span class={['chevron', { open: isOpen(item.key) }]}>
					<IconChevronRight
						class="icon"
						aria-hidden="true"
					/>
				</span>
				<span class="item-label">{@render sumText(item.group)}</span>
			</button>
		{:else if 'separator' in item}
			<div
				class="separator"
				role="separator"
			></div>
		{:else if 'heading' in item}
			<div class="group-heading heading">
				{@render sumText(item.heading)}
			</div>
		{:else if 'hint' in item}
			<div
				class="hint small-note"
				style:--depth={depth}
			>
				{item.hint}
			</div>
		{:else if 'title' in item}
			<div class="title">
				<span class="title-words">
					<span class="title-text">
						{#if item.kind}<FieldIcon kind={item.kind} />{/if}
						{@render sumText(item.title)}
					</span>
					{#if item.subtitle}
						<span class="subtitle small-note">
							{@render sumText(item.subtitle)}
						</span>
					{/if}
				</span>
				<!-- Icons only: the tooltip and the accessible name say what each does. -->
				{#each item.actions ?? [] as o (o.label)}
					<button
						role="menuitemcheckbox"
						aria-checked={!!o.checked}
						aria-label={o.label}
						{@attach tooltip(() => o.title ?? o.label)}
						disabled={o.disabled}
						onclick={() => {
							o.onclick();
							onclose();
						}}
						class={['tool-button compact action', { on: o.checked }]}
					>
						{#if o.icon}
							<o.icon
								class="icon"
								aria-hidden="true"
							/>
						{/if}
					</button>
				{/each}
				{#if item.description}
					<span class="about"><span>{item.description}</span></span>
				{/if}
			</div>
		{:else if 'options' in item}
			<!-- Labels share one column, as wide as the longest in this language. -->
			<div
				class="options"
				role="group"
				aria-label={item.label}
			>
				<span class="options-label small-note">
					{@render sumText(item.label)}
				</span>
				<div class="choices">
					{#each item.options as o (o.label)}
						<button
							role="menuitemradio"
							aria-checked={!!o.checked}
							disabled={o.disabled}
							aria-label={o.iconOnly ? o.label : undefined}
							{@attach tooltip(() =>
								o.iconOnly ? (o.title ?? o.label) : o.title
							)}
							onclick={() => {
								o.onclick();
								if (!o.keepOpen) onclose();
							}}
							class={[
								'tool-button compact choice',
								{ 'icon-only': o.iconOnly, on: o.checked }
							]}
						>
							{#if o.icon}
								<o.icon
									class="icon"
									aria-hidden="true"
								/>
							{/if}
							<!-- The button's baseline, which the row's label lines up with: an icon first
							     would lend it the icon's bottom edge instead. An icon alone keeps it
							     through a zero-width space. -->
							<span class="choice-label">
								{o.iconOnly ? '\u200b' : o.label}
							</span>
						</button>
					{/each}
					{#if item.input}
						{const input = $derived(item.input)}
						<!-- Keys typed here are the field's: none picks a menu item or moves through the menu.
						     Enter takes the value and closes the menu, as picking a choice does. -->
						<input
							class="form-control choice-input"
							inputmode="decimal"
							aria-label={input.label}
							placeholder={input.placeholder}
							{@attach tooltip(() => input.title)}
							value={input.value}
							onkeydown={(e) => {
								if (e.key === 'Escape') return;
								e.stopPropagation();
								if (composing(e) || e.key !== 'Enter') return;
								e.preventDefault();
								input.onchange(e.currentTarget.value);
								onclose();
							}}
							onchange={(e) => input.onchange(e.currentTarget.value)}
						/>
					{/if}
					{#if item.note}
						<span class="au-menu-note note small-note">
							{item.note}
						</span>
					{/if}
				</div>
			</div>
		{:else if item.action}
			<div
				class="item-row"
				role="none"
				style:--depth={depth}
			>
				{@render labelItem(item, depth)}
				<button
					class={[
						'tool-button compact action row-action',
						{ on: item.action.checked }
					]}
					role="menuitemcheckbox"
					aria-checked={item.action.checked}
					aria-label={item.action.label}
					{@attach tooltip(() => item.action?.title ?? item.action?.label)}
					onclick={() => item.action?.onclick()}
				>
					<item.action.icon
						class="icon"
						aria-hidden="true"
					/>
				</button>
			</div>
		{:else}
			{@render labelItem(item, depth)}
		{/if}
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.menu {
			display: grid;
			grid-template-columns: max-content minmax(0, 1fr);
			align-content: start;
			min-width: 11rem;
			max-width: min(27rem, calc(100vw - 1rem));
			max-height: min(70vh, 28rem);
			overflow-y: auto;
			padding-block: 0.25rem;
			font-size: var(--text-sm);
			/* Holding the keyboard after a right-click (see focusOnlyFromKeyboard): the open menu shows
			   where it is, and each item rings once the arrows reach it. */
			&:focus {
				outline: none;
			}
			/* Opens with a quick fade. */
			transition: opacity 120ms ease-out;
			@starting-style {
				opacity: 0;
			}
			@media (prefers-reduced-motion: reduce) {
				transition: none;
			}
			line-height: var(--text-sm--line-height);
			& > * {
				grid-column: span 2 / span 2;
			}
		}
		.menu :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
			flex-shrink: 0;
		}
		.separator {
			margin-block: 0.25rem;
			border-top: 1px solid var(--color-line-faint);
		}
		.heading {
			padding: 0.375rem 0.75rem 0.25rem;
		}
		.hint {
			padding: 0.25rem 0.75rem 0.375rem
				calc(0.75rem + var(--depth, 0) * 0.875rem);
		}
		.title {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			margin-bottom: 0.25rem;
			padding: 0.25rem 0.75rem 0.5rem;
			border-bottom: 1px solid var(--color-line-faint);
		}
		/* The name, and what its values were read as under it. */
		.title-words {
			display: flex;
			min-width: 0;
			flex: 1;
			flex-direction: column;
		}
		/* What the field means, in full, on a line of its own under the name. */
		.about {
			flex-basis: 100%;
			white-space: pre-line;
			overflow-wrap: anywhere;
			color: var(--color-ink-soft);
			/* Capped inside: a cap on the line itself would let it sit beside the name. */
			& > span {
				display: block;
				max-width: 18rem;
			}
		}
		.title-text {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-weight: 600;
			color: var(--color-ink);
		}
		/* The shared class named too: the compact button's padding would tie with this one's. */
		.action.tool-button {
			display: grid;
			width: 1.75rem;
			height: 1.75rem;
			flex-shrink: 0;
			place-items: center;
			padding: 0;
		}
		.choice {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
			white-space: nowrap;
		}
		/* Lit under the keyboard, as under the pointer. */
		.action,
		.choice {
			outline: none;
			&:not(.on):focus-visible {
				background-color: var(--color-tint);
			}
			/* Checked stays tinted under the pointer, even when it can't be pressed. */
			&.tool-button.on:disabled {
				background-color: var(--control-on-background);
			}
		}
		.choice-label {
			align-self: baseline;
		}
		/* No room for a label beside the icon: as narrow as its height. */
		.choice.icon-only {
			gap: 0;
			padding-inline: 0.375rem;
		}
		.options {
			display: grid;
			grid-template-columns: subgrid;
			align-items: baseline;
			column-gap: 0.5rem;
			padding: 0.25rem 0.75rem;
		}
		.choice-input {
			width: 6rem;
			padding-block: 0.125rem;
			font-size: var(--text-xs);
		}
		.choices {
			display: flex;
			min-width: 0;
			flex-wrap: wrap;
			gap: 0.25rem;
		}
		.note {
			flex-basis: 100%;
		}
		.item {
			align-items: center;
			gap: 0.5rem;
			padding: 0.375rem 0.75rem 0.375rem
				calc(0.75rem + var(--depth, 0) * 0.875rem);
			color: var(--color-ink-soft);
			&:disabled {
				color: var(--color-faint);
			}
		}
		.item-row {
			display: flex;
			align-items: center;
			padding-left: calc(0.75rem + var(--depth, 0) * 0.875rem);
			&:hover,
			&:focus-within {
				background-color: var(--color-tint);
			}
			/* The line's own tint covers the whole row; the button inside doesn't tint twice. */
			.item:hover,
			.item:focus-visible {
				background-color: transparent;
			}
		}
		.item-row .item {
			flex: 1;
			min-width: 0;
			padding-left: 0;
		}
		.row-action {
			margin-inline-end: 0.375rem;
		}
		.item-mark {
			display: inline-flex;
			flex-shrink: 0;
			color: var(--color-muted);
		}
		.menu :global(.item-icon) {
			color: var(--color-muted);
		}
		.group {
			color: var(--color-ink);
		}
		/* controls.css turns it down while open. */
		.chevron {
			display: inline-flex;
		}
		.check {
			width: 0.75rem;
			flex-shrink: 0;
			color: var(--color-accent);
		}
		.check :global(.check-icon) {
			width: 0.75rem;
			height: 0.75rem;
		}
		/* A label with what it does under it. The words wrap at a width of their own, so that they don't
		   make the menu as wide as its longest sentence. */
		.item-words {
			display: flex;
			min-width: 0;
			max-width: 18rem;
			flex-direction: column;
			gap: 0.125rem;
		}
		.item-words .item-label {
			font-weight: var(--weight-medium);
		}
		.item:has(.item-words) {
			align-items: baseline;
			padding-block: 0.5rem;
		}
		.item:not(:disabled) .item-words .item-label {
			color: var(--color-ink);
		}
		.item-label {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		/* The key that does the same, as a key cap (.key-cap) at the line's end, apart from the label. */
		.item-shortcut {
			align-self: center;
			margin-inline-start: auto;
			font-size: var(--text-xs);
			line-height: 1.4;
			color: var(--color-muted);
		}
		.item-label:has(+ .item-shortcut),
		.item-label:has(+ .item-note) {
			padding-inline-end: 1rem;
		}
		/* Under a finger: 8px between the choices and the icons, each 36px drawn and 44px to the
		   touch (controls.css). */
		@media (pointer: coarse) {
			.choices,
			.title {
				gap: 0.5rem;
			}
			/* Padding, not a least height: the label stays on the icon's line. */
			.choice.tool-button {
				min-width: 2.25rem;
				padding-block: 0.5rem;
			}
			.choice-input {
				padding-block: 0.5rem;
			}
			.action.tool-button,
			.row-action.tool-button {
				width: 2.25rem;
				height: 2.25rem;
			}
		}
		/* A fact about the item at the line's end, as a shortcut sits, but plain text. */
		.item-note {
			margin-inline-start: auto;
			font-size: var(--text-xs);
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
			white-space: nowrap;
		}
	}
</style>
