<script lang="ts">
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconImageOff from '~icons/lucide/image-off';
	import { t } from '../i18n/index';
	import type { PictureSource } from '../infer/gallery';

	/**
	 * Shows one picture as an image: from the data, or read from the opened folder as a blob: URL once
	 * `wanted` (a thumbnail scrolled near), never from the web.
	 */
	let {
		source,
		wanted = true,
		class: className
	}: {
		source: PictureSource;
		wanted?: boolean;
		class?: string;
	} = $props();

	const s = settings();
	const file = new FileBeside(s, () =>
		wanted && 'local' in source ? source.local : undefined
	);
	const src = $derived('inline' in source ? source.inline : file.url);
	let broken = $state(false);
</script>

{#if broken || file.missing || file.failed}
	<span
		class={['unreadable', className]}
		use:tooltip={t('pictures.gallery.unreadable')}
	>
		<IconImageOff aria-hidden="true" />
	</span>
{:else if src}
	<img
		{src}
		alt=""
		decoding="async"
		class={className}
		onerror={() => (broken = true)}
	/>
{:else}
	<span class={['pending', className]}></span>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.unreadable,
		.pending {
			display: flex;
			align-items: center;
			justify-content: center;
			background-color: var(--color-tint);
			color: var(--color-muted);
		}
		.unreadable :global(svg) {
			width: 1.5rem;
			height: 1.5rem;
		}
	}
</style>
