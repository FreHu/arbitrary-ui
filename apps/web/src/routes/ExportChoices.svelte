<!-- The chevron beside Export and the ways to export it lists: picking one exports that way and makes it the button's. -->
<script
	lang="ts"
	generics="Id extends string"
>
	import IconChevronDown from '~icons/lucide/chevron-down';
	import { floating } from '@arbitrary-ui/viewer/render/floating';
	import { focusedNear } from '@arbitrary-ui/viewer/render/shadow';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';

	let {
		choices,
		value,
		onchoose,
		label,
		disabled = false,
		class: buttonClass = ''
	}: {
		choices: { id: Id; label: string; hint: string; disabled?: boolean }[];
		/** What Export does now. */
		value: Id;
		onchoose: (id: Id) => void;
		/** The button's and the menu's name. */
		label: string;
		disabled?: boolean;
		class?: string;
	} = $props();

	/** The menu's width, which its right edge lines up with the button's by. */
	const WIDTH = 288;
	/** Where the menu opens; undefined while it's closed. */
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
		const list = [...e.currentTarget.querySelectorAll<HTMLElement>(ITEM)];
		const i = list.findIndex((b) => b === focusedNear(b));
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
	{disabled}
	class={buttonClass}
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
		class="size-3.5"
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
		class="fixed z-50 flex w-72 flex-col rounded-lg border border-line bg-surface p-1 shadow-lg"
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
				class="flex flex-col gap-0.5 rounded-md px-2.5 py-2 text-left outline-none hover:bg-tint focus-visible:bg-tint disabled:opacity-50 disabled:hover:bg-transparent {value
				=== c.id
					? 'bg-accent-soft'
					: ''}"
				onclick={() => choose(c.id)}
			>
				<span class="text-sm font-medium text-ink">{c.label}</span>
				<span class="text-xs text-muted">{c.hint}</span>
			</button>
		{/each}
	</div>
{/if}
