<script lang="ts">
	/**
	 * Shows, in the top bar, where what shows sits: the folders above it, each a click from showing,
	 * or else the open document's name.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import type { Folders } from './folders.svelte.ts';

	let {
		folders,
		name,
		path
	}: {
		folders: Folders;
		/** Names what shows, when no folder does. */
		name?: string;
		/** Holds the open file's path in its folder, for the tooltip. */
		path?: string;
	} = $props();
</script>

{#if folders.trail.length}
	<nav
		id="trail"
		class="trail"
		aria-label={t('app.folderPath')}
	>
		<ol>
			{#each folders.trail as step, i (i)}
				<li>
					{#if step.folder}
						{@const to = step.folder}
						<button
							class="link"
							onclick={() => folders.show(to.id, to.dir)}
						>
							{step.name}
						</button>
					{:else}
						<span
							aria-current="page"
							use:tooltip={path}
						>
							{step.name}
						</span>
					{/if}
				</li>
			{/each}
		</ol>
	</nav>
{:else if name}
	<span
		class="file-name"
		use:tooltip={path}
	>
		{name}
	</span>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.file-name {
			display: none;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			@media (width >= 80rem) {
				display: inline;
			}
		}
		.trail {
			min-width: 0;
			overflow: hidden;
			& ol {
				display: flex;
				align-items: center;
				min-width: 0;
			}
			/* The folders give way first, so what shows keeps its name longest. */
			& li {
				display: flex;
				flex-shrink: 4;
				min-width: 0;
				white-space: nowrap;
				&:last-child {
					flex-shrink: 1;
				}
			}
			& li + li::before {
				content: '›';
				padding-inline: 0.375rem;
				color: var(--color-muted);
			}
			& .link,
			& [aria-current] {
				overflow: hidden;
				text-overflow: ellipsis;
			}
			& .link {
				color: var(--color-muted);
			}
		}
	}
</style>
