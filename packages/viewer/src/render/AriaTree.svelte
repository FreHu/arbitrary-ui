<script lang="ts">
	// Links here point at URLs from the user's data, never at app routes.
	/* eslint-disable svelte/no-navigation-without-resolve */
	import type { AriaNode } from '@arbitrary-ui/core/infer/aria';
	import { HTTP_URL } from '@arbitrary-ui/core/infer/guards';

	/**
	 * An accessibility tree as an outline: each node's role, then its name, attributes
	 * (`level=1`, `checked`, the AI mode's `ref=e5`) and text; its properties (`/url`) under it.
	 */
	let { nodes }: { nodes: AriaNode[] } = $props();
</script>

{#snippet tree(list: AriaNode[], top: boolean)}
	<ul class={top ? '' : 'ml-1.5 border-l border-line pl-3'}>
		{#each list as n, i (i)}
			<li class="au-aria-node py-px">
				<div class="au-aria-line flex flex-wrap items-baseline gap-x-1.5">
					{#if n.role !== 'text'}
						<span class="au-aria-role font-mono text-[11px] text-muted">
							{n.role}
						</span>
					{/if}
					{#if n.name !== undefined}
						<span class="au-aria-name font-medium">{n.name}</span>
					{/if}
					{#each n.attrs as [k, v] (k)}
						<span
							class="au-aria-attr rounded bg-tint px-1 font-mono text-[10px] text-ink-soft"
						>
							{v === undefined ? k : `${k}=${v}`}
						</span>
					{/each}
					{#if n.text !== undefined}
						<span class="au-aria-text">{n.text}</span>
					{/if}
				</div>
				{#each Object.entries(n.props) as [k, v] (k)}
					<div class="font-mono text-[11px] break-all text-muted">
						{k}:
						{#if HTTP_URL.test(v)}
							<a
								class="text-accent hover:underline"
								href={v}
								target="_blank"
								rel="noreferrer noopener"
							>
								{v}
							</a>
						{:else}
							{v}
						{/if}
					</div>
				{/each}
				{#if n.children.length}
					{@render tree(n.children, false)}
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<div class="au-aria-tree text-xs">
	{@render tree(nodes, true)}
</div>
