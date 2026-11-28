<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Starter } from './editor-starters.ts';

	/**
	 * Shows over an empty editor tab what the tab is for and how to fill it, then a first option or
	 * rule or two that name the open file's own fields: a click puts one into the tab. Typing goes
	 * to the editor under it.
	 */
	let {
		title,
		about,
		starters,
		onpick
	}: {
		title: string;
		about: string;
		starters: Starter[];
		onpick: (text: string) => void;
	} = $props();
</script>

<div class="intro">
	<p class="title">{title}</p>
	<p>{about}</p>
	{#if starters.length}
		<p>{t('app.startersIntro')}</p>
		<ul>
			{#each starters as s (s.text)}
				<li>
					<button
						class="starter"
						onclick={() => onpick(s.text)}
					>
						<span class="label">{s.label}</span>
						<code>{s.shown}</code>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* Over the editor, its empty lines still taking a click: only the starters take the pointer. */
		.intro {
			pointer-events: none;
			position: absolute;
			top: 0;
			right: 0;
			left: 3.5rem;
			display: flex;
			max-width: 40rem;
			flex-direction: column;
			gap: 0.5rem;
			padding: 0.25rem 1rem 1rem 0.25rem;
			font-size: var(--text-sm);
			color: var(--color-muted);
		}
		p {
			margin: 0;
		}
		.title {
			font-weight: 600;
			color: var(--color-ink);
		}
		ul {
			display: flex;
			flex-direction: column;
			gap: 0.375rem;
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.starter {
			pointer-events: auto;
			display: flex;
			max-width: 100%;
			flex-direction: column;
			align-items: start;
			gap: 0.125rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			padding: 0.375rem 0.625rem;
			text-align: start;
			color: var(--color-ink);
			cursor: pointer;
		}
		@media (hover: hover) {
			.starter:hover {
				border-color: var(--color-accent-line);
				background-color: var(--color-tint);
			}
		}
		code {
			max-width: 100%;
			overflow: hidden;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			text-overflow: ellipsis;
			white-space: nowrap;
			color: var(--color-muted);
		}
	}
</style>
