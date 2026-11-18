<script lang="ts">
	// A sidebar section whose heading folds it away; the reader's fold stays for the next visit.
	import { untrack, type Snippet } from 'svelte';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import { load, save } from '@arbitrary-ui/core/input/storage';

	let {
		id,
		title,
		startsClosed = false,
		icon,
		actions,
		children
	}: {
		/** Names the remembered state. */
		id: string;
		title: string;
		/** Folded until the reader first opens it. */
		startsClosed?: boolean;
		icon?: Snippet;
		/** Buttons at the heading's right end, outside the fold toggle. */
		actions?: Snippet;
		children: Snippet;
	} = $props();

	const key = untrack(() => `arbitrary-ui:sidebar:${id}`);
	const kept = untrack(() => load(key) ?? (startsClosed ? 'closed' : 'open'));
	let open = $state(kept !== 'closed');

	function toggle() {
		open = !open;
		save(key, open ? 'open' : 'closed');
	}
</script>

<section aria-label={title}>
	<h2 class="group-heading heading">
		<button
			class="toggle"
			aria-expanded={open}
			onclick={toggle}
		>
			<IconChevronRight
				class="chevron arrow {open ? 'open' : ''}"
				aria-hidden="true"
			/>
			{@render icon?.()}
			{title}
		</button>
		{#if open}{@render actions?.()}{/if}
	</h2>
	{#if open}{@render children()}{/if}
</section>

<style>
	@layer reset, base, components;
	@layer components {
		.heading {
			display: flex;
			align-items: center;
			padding: 0 0.25rem 0.25rem;
			font-weight: 600;
		}
		.toggle {
			display: flex;
			flex: 1;
			flex-shrink: 0;
			align-items: center;
			gap: 0.375rem;
			padding: 0.125rem 0.25rem;
			border-radius: var(--radius-sm);
			text-align: left;
			white-space: nowrap;
			text-transform: uppercase;
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink-soft);
				}
			}
			/* The section's icon, from the icon snippet; the chevron is smaller. */
			& > :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
			& > :global(.arrow) {
				width: 0.75rem;
				height: 0.75rem;
			}
		}
	}
</style>
