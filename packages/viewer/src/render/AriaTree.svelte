<script lang="ts">
	// Links here point at URLs from the user's data, never at app routes.
	import type { AriaNode } from '@arbitrary-ui/core/infer/formats/aria';
	import { HTTP_URL } from '@arbitrary-ui/core/infer/guards';

	/**
	 * Shows an accessibility tree as an outline: each node's role, then its name, attributes
	 * (`level=1`, `checked`, the AI mode's `ref=e5`) and text; its properties (`/url`) under it.
	 */
	let { nodes }: { nodes: AriaNode[] } = $props();
</script>

{#snippet tree(list: AriaNode[], top: boolean)}
	<ul class={{ nested: !top }}>
		{#each list as n, i (i)}
			<li class="au-aria-node node">
				<div class="au-aria-line line">
					{#if n.role !== 'text'}
						<span class="au-aria-role role">
							{n.role}
						</span>
					{/if}
					{#if n.name !== undefined}
						<span class="au-aria-name name">{n.name}</span>
					{/if}
					{#each n.attrs as [k, v] (k)}
						<span class="au-aria-attr badge attr">
							{v === undefined ? k : `${k}=${v}`}
						</span>
					{/each}
					{#if n.text !== undefined}
						<span class="au-aria-text">{n.text}</span>
					{/if}
				</div>
				{#each Object.entries(n.props) as [k, v] (k)}
					<div class="prop">
						{k}:
						{#if HTTP_URL.test(v)}
							<!-- eslint-disable svelte/no-navigation-without-resolve -- an address on the web that the data holds, never an app route -->
							<a
								class="link"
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

<div class="au-aria-tree aria-tree">
	{@render tree(nodes, true)}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.aria-tree {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.nested {
			margin-inline-start: 0.375rem;
			padding-inline-start: 0.75rem;
			border-inline-start: 1px solid var(--color-line);
		}
		.node {
			padding-block: 1px;
		}
		.line {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			column-gap: 0.375rem;
		}
		.role,
		.prop {
			font-family: var(--font-mono);
			font-size: 11px;
			color: var(--color-muted);
		}
		.prop {
			word-break: break-all;
		}
		.name {
			font-weight: var(--weight-medium);
		}
		.attr {
			padding-inline: 0.25rem;
			font-family: var(--font-mono);
			font-size: 10px;
		}
	}
</style>
