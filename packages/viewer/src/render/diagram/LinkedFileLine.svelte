<script lang="ts">
	import { whenCut } from '../tooltip.svelte.ts';
	import LinkedFileIcon from './LinkedFileIcon.svelte';
	import type { FileNode } from './linked-files.svelte.ts';
	import { toldOf } from './linked-text';

	/** Shows a file in its line of the list or its row of a box: its kind, its name as a link, and what there is to know of it. */
	let {
		node,
		format,
		grouped,
		told,
		plain = false
	}: {
		/** Says something else at the line's end than what the document says of the file. */
		told?: string;
		/** Shows the name as text, where a click is to do something else than open the file. */
		plain?: boolean;
		node: FileNode;
		/** Writes a count. */
		format: (n: number) => string;
		/** Says a heading over it tells whether it shows or is missing. */
		grouped: boolean;
	} = $props();
	const { file } = $derived(node);
</script>

<LinkedFileIcon {file} />
{#if plain}
	<span
		class="name"
		{@attach whenCut()}
	>
		{file.name}
	</span>
{:else}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- a path in the reader's folder, which the host opens, never an app route -->
	<a
		href={file.href}
		tabindex="-1"
		class={['link name', { warn: file.found === 'missing' }]}
		{@attach whenCut()}
	>
		{file.name}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/if}
<span
	class="folder"
	{@attach whenCut()}
>
	{file.folder}
</span>
<span class="told">{told ?? toldOf(node, format, grouped)}</span>

<style>
	@layer reset, base, components;
	@layer components {
		/* The name keeps its room: its folder takes what is left. */
		.name {
			flex: 0 1 auto;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.warn {
			color: var(--color-warn);
		}
		.folder,
		.told {
			font-size: var(--text-xs);
			color: var(--color-muted);
		}
		.folder {
			flex: 1 1 0%;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.told {
			flex: none;
			margin-left: auto;
		}
	}
</style>
