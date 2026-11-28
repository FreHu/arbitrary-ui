<script lang="ts">
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconImageOff from '~icons/lucide/image-off';
	import { t } from '../i18n/index';
	import type { PictureSource } from '../infer/gallery';
	import { whyUndrawn } from '../infer/picture';

	/**
	 * Shows one picture as an image: from the data, or read from the opened folder as a blob: URL once
	 * `wanted` (a thumbnail scrolled near), never from the web. One the browser doesn't draw (HEIC,
	 * TIFF) shows the preview its EXIF carries; one that can't show says why.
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
	/** Says why the browser couldn't draw it, once it tried and the file was looked at. */
	let undrawn = $state<
		{ format: string; preview?: string } | { damaged: true }
	>();
	let broken = $state(false);

	$effect(() => {
		void src;
		broken = false;
		undrawn = undefined;
	});
	$effect(() => {
		const blob = file.blob;
		if (!broken) return;
		if (!blob) {
			undrawn = { damaged: true };
			return;
		}
		let gone = false;
		let made: string | undefined;
		inBackground(
			blob.arrayBuffer().then(async (b) => {
				const why = await whyUndrawn(new Uint8Array(b));
				if (gone) return;
				if ('format' in why && why.preview)
					made = URL.createObjectURL(
						new Blob([why.preview as Uint8Array<ArrayBuffer>], {
							type: 'image/jpeg'
						})
					);
				undrawn =
					'damaged' in why ? why : { format: why.format, preview: made };
			})
		);
		return () => {
			gone = true;
			if (made) URL.revokeObjectURL(made);
		};
	});

	const why = $derived.by(() => {
		if (file.missing) return t('pictures.gallery.missing');
		if (file.failed)
			return t('pictures.gallery.readFailed', { reason: file.failed });
		if (!undrawn) return undefined;
		if ('damaged' in undrawn) return t('pictures.gallery.damaged');
		return t(
			undrawn.preview
				? 'pictures.gallery.preview'
				: 'pictures.gallery.cantShow',
			{
				format: undrawn.format
			}
		);
	});
	const preview = $derived(
		undrawn && 'preview' in undrawn ? undrawn.preview : undefined
	);
</script>

{#if preview}
	<img
		src={preview}
		alt=""
		decoding="async"
		class={className}
		use:tooltip={why}
	/>
{:else if why}
	<span
		class={['unreadable', className]}
		use:tooltip={why}
	>
		<IconImageOff aria-hidden="true" />
	</span>
{:else if src && !broken}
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
