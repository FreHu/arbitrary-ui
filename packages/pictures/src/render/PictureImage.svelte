<script lang="ts">
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconImageOff from '~icons/lucide/image-off';
	import { t } from '../i18n/index';
	import type { PictureSource } from '../infer/gallery';
	import { whyUndrawn } from '../infer/picture';
	import { thumbnailOf } from './thumbnail';

	/**
	 * Shows one picture as an image: from the data, or read from the opened folder as a blob: URL once
	 * `wanted` (a thumbnail scrolled near), never from the web. One the browser doesn't draw (HEIC,
	 * TIFF) shows the preview its EXIF carries; one that can't show says why. As a `thumbnail`, a file's
	 * picture is made small once and drawn still: a full picture scaled down by CSS is decoded again
	 * whenever it is drawn, and an animated GIF draws every frame.
	 */
	let {
		source,
		wanted = true,
		thumbnail = false,
		class: className
	}: {
		source: PictureSource;
		wanted?: boolean;
		thumbnail?: boolean;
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

	/** Holds the thumbnail made from the file; `failed` where the browser couldn't decode it (the img then says why). */
	let small = $state.raw<ImageBitmap | 'failed'>();
	$effect(() => {
		const blob = thumbnail ? file.blob : undefined;
		if (!blob) return;
		let gone = false;
		let made: ImageBitmap | undefined;
		inBackground(
			thumbnailOf(blob).then(
				(b) => {
					if (gone) b.close();
					else small = made = b;
				},
				() => {
					if (!gone) small = 'failed';
				}
			)
		);
		return () => {
			gone = true;
			made?.close();
			small = undefined;
		};
	});

	/** Draws the thumbnail into its canvas, at the bitmap's own size: CSS fits it to the box. */
	function draw(canvas: HTMLCanvasElement, bitmap: ImageBitmap) {
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
	}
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
{:else if small instanceof ImageBitmap}
	<canvas
		class={className}
		use:draw={small}
	></canvas>
{:else if thumbnail && file.blob && !small}
	<span class={['pending', className]}></span>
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
