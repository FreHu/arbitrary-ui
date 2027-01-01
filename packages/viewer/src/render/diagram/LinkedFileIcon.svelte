<script lang="ts">
	import { isDataName } from '@arbitrary-ui/core/infer/file-names';
	import {
		DRAWN_FENCES,
		isMarkdownName
	} from '@arbitrary-ui/core/infer/markdown';
	import { isImageLink } from '@arbitrary-ui/core/infer/values/media';
	import IconCode from '~icons/lucide/code';
	import IconDrawing from '~icons/lucide/workflow';
	import IconFile from '~icons/lucide/file';
	import IconFileText from '~icons/lucide/file-text';
	import IconFolder from '~icons/lucide/folder';
	import IconImage from '~icons/lucide/image';
	import IconMissing from '~icons/lucide/circle-alert';
	import IconTable from '~icons/lucide/table';
	import type { LinkedFile } from './linked-files.svelte.ts';

	/** Shows what a file is, by its name: a text, a picture, data, a folder; or that there is none. Or what a fenced block holds. */
	let {
		file,
		lang
	}: {
		file?: LinkedFile;
		/** Names the language of a fenced block. */ lang?: string;
	} = $props();

	/** Tells data, a drawing and code apart by the language a fence names. */
	function fenceIcon(lang: string) {
		if (isDataName(`block.${lang}`)) return IconTable;
		return (DRAWN_FENCES as readonly string[]).includes(lang)
			? IconDrawing
			: IconCode;
	}
	const Icon = $derived.by(() => {
		if (lang !== undefined) return fenceIcon(lang);
		if (!file || file.found === 'missing') return IconMissing;
		if (file.found === 'folder') return IconFolder;
		if (isMarkdownName(file.name)) return IconFileText;
		if (isImageLink(file.name, [])) return IconImage;
		return isDataName(file.name) ? IconTable : IconFile;
	});
</script>

<span class={['kind', { gone: file?.found === 'missing' }]}>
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
