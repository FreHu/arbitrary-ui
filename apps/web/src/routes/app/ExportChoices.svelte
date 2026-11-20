<!-- Shows the chevron beside Export and the ways to export it lists: picking one exports that way and makes it the button's. -->
<script
	lang="ts"
	generics="Id extends string"
>
	import IconChevronDown from '~icons/lucide/chevron-down';
	import { floating } from '@arbitrary-ui/viewer/render/floating';
	import { menuCursor } from '@arbitrary-ui/viewer/render/menu';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';

	let {
		choices,
		value,
		onchoose,
		label,
		disabled = false,
		class: buttonClass = '',
		id
	}: {
		choices: { id: Id; label: string; hint: string; disabled?: boolean }[];
		/** Holds what Export does now. */
		value: Id;
		onchoose: (id: Id) => void;
		/** Holds the button's and the menu's name. */
		label: string;
		disabled?: boolean;
		class?: string;
		/** Gives the button an id, where it is once on the page. */
		id?: string;
	} = $props();

	/** Sets the menu's width, which its right edge lines up with the button's by. */
	const WIDTH = 288;
	/** Holds where the menu opens; undefined while it's closed. */
	let at = $state<{ x: number; y: number }>();
	let button = $state<HTMLButtonElement>();

	const ITEM = '[role="menuitemradio"]:not(:disabled)';

	function choose(id: Id) {
		at = undefined;
		onchoose(id);
	}

	/** Up and down walk the choices that are on, wrapping; Tab leaves and closes. */
	function onkeydown(e: KeyboardEvent & { currentTarget: HTMLElement }) {
		// The menu from the event: Esc has already closed it and unbound any reference.
		const { list, index: i } = menuCursor(e, ITEM);
		if (e.key === 'ArrowDown') list[(i + 1) % list.length]?.focus();
		else if (e.key === 'ArrowUp')
			list[(i - 1 + list.length) % list.length]?.focus();
		else if (e.key === 'Home') list[0]?.focus();
		else if (e.key === 'End') list.at(-1)?.focus();
		else if (e.key === 'Tab') at = undefined;
		else return;
		if (e.key !== 'Tab') e.preventDefault();
	}
</script>

<button
	bind:this={button}
	{id}
	{disabled}
	class="opener {buttonClass}"
	aria-label={label}
	aria-haspopup="menu"
	aria-expanded={at !== undefined}
	use:tooltip={label}
	onclick={() => {
		if (at) at = undefined;
		else {
			const r = button!.getBoundingClientRect();
			at = { x: r.right - WIDTH, y: r.bottom + 4 };
		}
	}}
>
	<IconChevronDown
		class="icon"
		aria-hidden="true"
	/>
</button>
{#if at}
	<div
		use:floating={{
			...at,
			anchor: button,
			onclose: () => (at = undefined),
			focus: `${ITEM}[aria-checked="true"]`
		}}
		class="popup menu"
		role="menu"
		aria-label={label}
		tabindex="-1"
		{onkeydown}
	>
		{#each choices as c (c.id)}
			<button
				role="menuitemradio"
				aria-checked={value === c.id}
				disabled={c.disabled}
				class="menu-item choice"
				class:chosen={value === c.id}
				onclick={() => choose(c.id)}
			>
				<span class="name">{c.label}</span>
				<span class="hint">{c.hint}</span>
			</button>
		{/each}
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.opener :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		.menu {
			display: flex;
			flex-direction: column;
			width: 18rem;
			padding: 0.25rem;
		}
		.choice {
			flex-direction: column;
			gap: 0.125rem;
			padding: 0.5rem 0.625rem;
			border-radius: var(--radius-md);
			&:disabled {
				opacity: 0.5;
			}
			/* The pointer's and the keyboard's tint still show over the chosen one. */
			&.chosen {
				background-color: var(--color-accent-soft);
				&:focus-visible {
					background-color: var(--color-tint);
				}
				@media (hover: hover) {
					&:hover {
						background-color: var(--color-tint);
					}
					&:disabled:hover {
						background-color: transparent;
					}
				}
			}
		}
		.name {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 500;
			color: var(--color-ink);
		}
		.hint {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
	}
</style>
