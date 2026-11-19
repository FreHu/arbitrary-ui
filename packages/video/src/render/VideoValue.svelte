<script lang="ts">
	import type { ValueProps } from '@arbitrary-ui/viewer/plugins';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import type { VideoFormatted } from '../core';
	import { t } from '../i18n/index';
	import { undecodedPicture } from '../infer/video';

	/**
	 * A video file in the opened folder, played from it: the browser streams it as it plays, the
	 * whole file is never read at once. In a table cell, its path only.
	 */
	let { f, parent, clamp }: ValueProps = $props();
	const src = $derived((f as VideoFormatted).data.src);

	const s = settings();
	const file = new FileBeside(s, () => (clamp ? undefined : src));
	const undecoded = $derived(undecodedPicture(parent));
	/** The size its headers give, so the pane doesn't jump when the picture arrives. */
	const ratio = $derived.by(() => {
		const p = parent as Record<string, unknown> | undefined;
		return typeof p?.width === 'number' && typeof p.height === 'number'
			? `${p.width} / ${p.height}`
			: undefined;
	});
	let failed = $state(false);
	let noPicture = $state(false);
	$effect(() => {
		void src;
		failed = false;
		noPicture = false;
	});
</script>

{#if clamp}
	<span class="au-video-path">{f.text}</span>
{:else}
	<div class="au-video">
		{#if file.missing || file.failed}
			<p class="note">{t('video.player.unreadable')}</p>
		{:else}
			<!-- Subtitles inside the file aren't read yet. -->
			<!-- svelte-ignore a11y_media_has_caption -->
			<video
				controls
				preload="metadata"
				src={file.url}
				style:aspect-ratio={ratio}
				onerror={() => (failed = true)}
				onloadedmetadata={(e) => (noPicture = e.currentTarget.videoWidth === 0)}
			></video>
			{#if failed}
				<p
					class="note"
					role="status"
				>
					{undecoded
						? t('video.player.cantPlayPicture', { codec: undecoded })
						: t('video.player.cantPlay')}
				</p>
			{:else if noPicture}
				<p
					class="note"
					role="status"
				>
					{t('video.player.noPicture')}
				</p>
			{/if}
		{/if}
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.au-video {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			width: 100%;
		}
		video {
			display: block;
			width: 100%;
			max-height: 75vh;
			background-color: black;
			border-radius: var(--radius, 4px);
		}
		.note {
			margin: 0;
			color: var(--color-muted);
		}
	}
</style>
