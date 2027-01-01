<script lang="ts">
	import { isDataName } from '@arbitrary-ui/core/infer/file-names';
	import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
	import { isImageLink } from '@arbitrary-ui/core/infer/values/media';
	import IconFile from '~icons/lucide/file';
	import IconFileText from '~icons/lucide/file-text';
	import IconFolder from '~icons/lucide/folder';
	import IconImage from '~icons/lucide/image';
	import IconMissing from '~icons/lucide/circle-alert';
	import IconTable from '~icons/lucide/table';
	import type { LinkedFile } from './linked-files.svelte.ts';

	/** Shows what a file is, by its name: a text, a picture, data, a folder; or that there is none. */
	let { file }: { file: LinkedFile } = $props();

	const Icon = $derived.by(() => {
		if (file.found === 'missing') return IconMissing;
		if (file.found === 'folder') return IconFolder;
		if (isMarkdownName(file.name)) return IconFileText;
		if (isImageLink(file.name, [])) return IconImage;
		return isDataName(file.name) ? IconTable : IconFile;
	});
</script>

<span class={['kind', { gone: file.found === 'missing' }]}>
	<Icon aria-hidden="true" />
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.kind {
			flex: none;
			width: 1rem;
			height: 1rem;
			color: var(--color-muted);
			&.gone {
				color: var(--color-warn);
			}
		}
		.kind > :global(svg) {
			width: 100%;
			height: 100%;
		}
	}
</style>
