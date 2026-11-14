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

	const item =
		'flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-1 text-left text-xs';
	const itemOff = 'text-ink-soft hover:bg-tint';
	const itemOn = 'bg-accent-soft text-accent';

	/** Categories folded open or shut by the reader; the rest open only around the example on show. */
	const toggled = $state<Record<string, boolean>>({});
	const isOpen = (g: (typeof groups)[number]) =>
		toggled[g.category] ?? g.examples.some((e) => e.id === exampleId);
</script>

<nav
	class="au-sidebar flex h-full min-h-0 flex-col gap-3 overflow-y-auto border-r border-line bg-surface p-2"
	aria-label={t('sidebar.documents')}
>
	{@render children?.()}
	<SidebarSection
		id="examples"
		title={t('sidebar.examples')}
	>
		{#snippet icon()}
			<IconBookOpen
				class="size-3.5"
				aria-hidden="true"
			/>
		{/snippet}
		<ul>
			{#each groups as g (g.category)}
				{@const open = isOpen(g)}
				<li>
					<button
						class="group {item} {itemOff} font-medium"
						aria-expanded={open}
						onclick={() => (toggled[g.category] = !open)}
					>
						<IconChevronRight
							class="size-3 shrink-0 text-muted transition-transform {open
								? 'rotate-90'
								: ''}"
							aria-hidden="true"
						/>
						<span class="truncate">{g.name}</span>
						<!-- Darker on the hover tint, where the muted grey falls under 4.5:1. -->
						<span
							class="ml-auto text-muted tabular-nums group-hover:text-ink-soft"
						>
							{g.examples.length}
						</span>
					</button>
					{#if open}
						<ul class="ml-3 border-l border-line pl-1">
							{#each g.examples as e (e.id)}
								<li>
									<button
										class="{item} {e.id === exampleId ? itemOn : itemOff}"
										aria-current={e.id === exampleId ? 'true' : undefined}
										use:tooltip={e.file ?? `${e.id}.json`}
										onclick={() => onpick(e.id)}
									>
										<span class="truncate">{e.name}</span>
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
