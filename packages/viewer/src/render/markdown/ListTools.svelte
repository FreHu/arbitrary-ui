<script lang="ts">
	// Shows what can be done to a whole list of a markdown file while Edit is on, under it: Add item opens the
	// list with a new item at its end (prose-editing.ts).
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconPlus from '~icons/lucide/plus';

	let { onadd }: { onadd: () => void } = $props();
</script>

<div class="au-list-tools">
	<button
		type="button"
		onclick={onadd}
	>
		<IconPlus aria-hidden="true" />
		{t('table.addItem')}
	</button>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* Close under the list, its last line's room taken back, the boxes' column its own. */
		.au-list-tools {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 1rem;
			margin-block: -0.75em 1em;
			@media print {
				display: none;
			}
		}
		button {
			display: flex;
			align-items: center;
			gap: 0.4em;
			min-height: 1.5rem;
			padding: 0;
			border: none;
			border-radius: var(--radius-sm);
			background: none;
			color: var(--color-muted);
			font-size: 0.9em;
			cursor: pointer;
			@media (pointer: coarse) {
				min-height: 2.5rem;
				padding-inline-end: 0.75rem;
			}
			@media (hover: hover) {
				&:hover {
					color: var(--color-accent);
				}
			}
			&:focus-visible {
				outline: 2px solid var(--color-accent);
				outline-offset: 0.125rem;
			}
			:global(svg) {
				flex: none;
				width: 1em;
				height: 1em;
			}
		}
	}
</style>
