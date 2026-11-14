<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	// What can be open: the reader's files and folders, and the examples.
	import type { Snippet } from 'svelte';
	import IconBookOpen from '~icons/lucide/book-open';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import type { ExampleGroup } from '@arbitrary-ui/examples';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import SidebarSection from './SidebarSection.svelte';

	let {
		groups,
		exampleId,
		onpick,
		children
	}: {
		groups: ExampleGroup[];
		/** The example the editor still matches; '' when it shows something else. */
		exampleId: string;
		onpick: (id: string) => void;
		/** Sections above the examples: the reader's own files. */
		children?: Snippet;
	} = $props();

	/** Categories folded open or shut by the reader; the rest open only around the example on show. */
	const toggled = $state<Record<string, boolean>>({});
	const isOpen = (g: (typeof groups)[number]) =>
		toggled[g.category] ?? g.examples.some((e) => e.id === exampleId);
</script>

<nav
	class="au-sidebar sidebar"
	aria-label={t('sidebar.documents')}
>
	{@render children?.()}
	<SidebarSection
		id="examples"
		title={t('sidebar.examples')}
	>
		{#snippet icon()}
			<IconBookOpen aria-hidden="true" />
		{/snippet}
		<ul>
			{#each groups as g (g.category)}
				{@const open = isOpen(g)}
				<li>
					<button
						class="side-item category"
						aria-expanded={open}
						onclick={() => (toggled[g.category] = !open)}
					>
						<IconChevronRight
							class="chevron arrow {open ? 'open' : ''}"
							aria-hidden="true"
						/>
						<span class="name">{g.name}</span>
						<!-- Darker on the hover tint, where the muted grey falls under 4.5:1. -->
						<span class="count">
							{g.examples.length}
						</span>
					</button>
					{#if open}
						<ul class="side-children">
							{#each g.examples as e (e.id)}
								<li>
									<button
										class="side-item"
										class:on={e.id === exampleId}
										aria-current={e.id === exampleId ? 'true' : undefined}
										use:tooltip={e.file ?? `${e.id}.json`}
										onclick={() => onpick(e.id)}
									>
										<span class="name">{e.name}</span>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</li>
			{/each}
		</ul>
	</SidebarSection>
</nav>

<style>
	@layer reset, base, components;
	@layer components {
		.sidebar {
			display: flex;
			flex-direction: column;
			gap: 0.75rem;
			height: 100%;
			min-height: 0;
			overflow-y: auto;
			padding: 0.5rem;
			border-right: 1px solid var(--color-line);
			background-color: var(--color-surface);
		}
		.category {
			font-weight: 500;
			& :global(.arrow) {
				width: 0.75rem;
				height: 0.75rem;
				color: var(--color-muted);
			}
			@media (hover: hover) {
				&:hover .count {
					color: var(--color-ink-soft);
				}
			}
		}
		.name {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.count {
			margin-left: auto;
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
		}
	}
</style>
