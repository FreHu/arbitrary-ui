<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { capsOf, type KeyGroup } from './key-list';

	/**
	 * Lists the keys, a group for each place they work (`?` opens it): the group of the place the
	 * keyboard was in first, the rest as given. Esc or Close shuts it, focus back where it was.
	 */
	let {
		groups,
		here,
		onclose
	}: {
		groups: KeyGroup[];
		/** Names the place the keyboard was in (KeyGroup.place): its group comes first. */
		here?: string;
		onclose: () => void;
	} = $props();

	const title = $props.id();
	let dialog = $state<HTMLDialogElement>();
	const shown = $derived([
		...groups.filter((g) => g.place === here),
		...groups.filter((g) => g.place !== here)
	]);
	onMount(() => dialog?.showModal());
</script>

<!-- A modal in the top layer; the browser puts focus back where it was when it closes. -->
<dialog
	bind:this={dialog}
	class="au-keys modal"
	aria-labelledby={title}
	{onclose}
>
	<div class="head">
		<h2
			id={title}
			class="question-title"
		>
			{t('keys.title')}
		</h2>
		<button
			class="secondary-button"
			onclick={() => dialog?.close()}
		>
			{t('keys.close')}
		</button>
	</div>
	{#each shown as group (group.place)}
		<section
			class="group"
			aria-labelledby="{title}-{group.place}"
		>
			<h3
				id="{title}-{group.place}"
				class="group-title"
			>
				{group.title}
				{#if group.place === here}<span class="here">
						{t('keys.here')}
					</span>{/if}
			</h3>
			<dl class="lines">
				{#each group.lines as line (line.does)}
					<dt class="keys">
						{#each line.keys as chord, i (chord)}
							{#if i}<span class="or">/</span>{/if}
							<!-- A comma: one press after another (Esc, then Tab). -->
							{#each chord.split(',') as press, k (k)}
								{#if k}<span class="plus">,</span>{/if}
								{#each capsOf(press) as cap, j (j)}
									{#if j}<span class="plus">+</span>{/if}<kbd>{cap}</kbd>
								{/each}
							{/each}
						{/each}
					</dt>
					<dd class="does">{line.does}</dd>
				{/each}
			</dl>
		</section>
	{/each}
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.au-keys {
			width: min(40rem, calc(100vw - 2rem));
			padding: 0 1.25rem 1.25rem;
			max-height: calc(100vh - 4rem);
			overflow-y: auto;
		}
		/* The title and Close stay in view while the list scrolls under them. */
		.head {
			position: sticky;
			top: 0;
			z-index: 1;
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 1rem;
			margin-inline: -1.25rem;
			padding: 0.875rem 1.25rem 0.75rem;
			border-bottom: 1px solid var(--color-line);
			background-color: var(--color-surface);
			.question-title {
				margin: 0;
			}
		}
		.group {
			padding-top: 1rem;
			& + .group {
				margin-top: 1rem;
				border-top: 1px solid var(--color-line);
			}
		}
		/* A group's name: small capitals over its lines, as the settings name their sections. */
		.group-title {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 600;
			letter-spacing: 0.04em;
			text-transform: uppercase;
			color: var(--color-muted);
		}
		.here {
			padding: 0 0.375rem;
			border-radius: var(--radius-sm);
			background-color: var(--color-tint);
			color: var(--color-ink-soft);
			font-weight: 500;
			letter-spacing: normal;
			text-transform: none;
		}
		.lines {
			display: grid;
			/* One width for the keys in every group, so the words line up down the list. */
			grid-template-columns: 11rem 1fr;
			gap: 0.375rem 1rem;
			margin-top: 0.375rem;
			@media (width < 32rem) {
				grid-template-columns: 1fr;
				gap: 0.125rem;
				.does {
					margin-bottom: 0.375rem;
				}
			}
		}
		.keys {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.25rem;
		}
		kbd {
			padding: 0.0625rem 0.375rem;
			border: 1px solid var(--color-line);
			border-bottom-width: 2px;
			border-radius: var(--radius-sm);
			background-color: var(--color-surface);
			font-family: var(--font-sans);
			font-size: var(--text-xs);
			white-space: nowrap;
		}
		.or,
		.plus {
			color: var(--color-muted);
			font-size: var(--text-xs);
		}
		.does {
			color: var(--color-ink-soft);
		}
	}
</style>
