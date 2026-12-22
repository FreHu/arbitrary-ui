<script lang="ts">
	// Lists a combobox's options under its field, in the top layer (popover), so no scroll box cuts it
	// off: the arrows and Enter in the field choose (it says which with `active`), a pointer picks
	// here without taking the focus away. Its looks are the shared `.listbox` (blocks.css).
	let {
		id,
		field,
		label,
		options,
		active,
		end = false,
		onpick
	}: {
		/** Starts its options' ids, `${id}-${i}`, for the field's aria-activedescendant; it is `${id}-list`. */
		id: string;
		/** Holds the field it lists for, to sit under. */
		field: HTMLElement | undefined;
		label: string;
		options: readonly { text: string; current: boolean }[];
		active: number;
		/** Lines it up with the field's end rather than its start. */
		end?: boolean;
		onpick: (i: number) => void;
	} = $props();

	let list = $state<HTMLElement>();

	$effect(() => {
		if (!list || !field) return;
		const r = field.getBoundingClientRect();
		Object.assign(
			list.style,
			end
				? { left: `${r.right}px`, translate: '-100% 0' }
				: { left: `${r.left}px`, minWidth: `${r.width}px` },
			{ top: `${r.bottom + 2}px` }
		);
		if (!list.matches(':popover-open')) list.showPopover();
	});
</script>

<ul
	bind:this={list}
	id="{id}-list"
	class="listbox"
	role="listbox"
	aria-label={label}
	popover="manual"
	onpointerdown={(e) => e.preventDefault()}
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
			{o.text}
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
