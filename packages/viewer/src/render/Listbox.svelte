<script lang="ts">
	// Lists a combobox's options at its field, in the top layer (popover), so no scroll box cuts it
	// off: under it, or above where there is more room, following it as the page scrolls. The arrows
	// and Enter in the field choose (it says which with `active`, kept in view), a pointer picks here
	// without taking the focus away. Its looks are the shared `.listbox` (blocks.css).
	import { sumText } from './SumText.svelte';
	import { untrack } from 'svelte';
	import { followField } from './floating';
	import { keepChosenInView } from './list-walk.svelte';

	let {
		id,
		field,
		label,
		options,
		active,
		end = false,
		onpick,
		onclose
	}: {
		/** Starts its options' ids, `${id}-${i}`, for the field's aria-activedescendant; it is `${id}-list`. */
		id: string;
		/** Holds the field it lists for, to sit at. */
		field: HTMLElement | undefined;
		label: string;
		options: readonly { text: string; current: boolean }[];
		active: number;
		/** Lines it up with the field's end rather than its start. */
		end?: boolean;
		onpick: (i: number) => void;
		/** Closes the list: the field has left the view. */
		onclose: () => void;
	} = $props();

	/** Keeps the list at its field. */
	function atField(list: HTMLElement) {
		const at = field;
		if (!at) return;
		if (!end) list.style.minWidth = `${at.getBoundingClientRect().width}px`;
		const follow = untrack(() =>
			followField(list, at, {
				anchor: () => at.getBoundingClientRect(),
				end,
				onleave: onclose
			})
		);
		$effect(() => {
			void options;
			untrack(follow.place);
		});
		return follow.destroy;
	}
</script>

<ul
	id="{id}-list"
	class="listbox"
	role="listbox"
	aria-label={label}
	popover="manual"
	onpointerdown={(e) => e.preventDefault()}
	{@attach atField}
	{@attach keepChosenInView}
>
	{#each options as o, i (i)}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<li
			id="{id}-{i}"
			role="option"
			aria-selected={i === active}
			class={{ current: o.current }}
			onclick={() => onpick(i)}
		>
			{@render sumText(o.text)}
		</li>
	{/each}
</ul>

<style>
	@layer reset, base, components;
	@layer components {
		/* Inside a page's markdown, its lists' bullets and indent mustn't reach it. */
		ul.listbox {
			padding: 0.25rem;
			& > li {
				display: block;
				margin: 0;
				list-style: none;
			}
		}
		li.current {
			font-weight: var(--weight-medium);
		}
	}
</style>
