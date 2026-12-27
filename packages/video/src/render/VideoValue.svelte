<script lang="ts">
	import type { ValueProps } from '@arbitrary-ui/viewer/plugins';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import type { VideoFormatted } from '../core';
	import { t } from '../i18n/index';
	import { undecodedPicture } from '../infer/video';
	import type { SubtitleTrack } from '../infer/subtitles';
	import { PlayerSubtitles } from './player-subtitles.svelte';
	import { numberFormat } from '@arbitrary-ui/core/i18n/intl';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import { subtitleLabel as labelOf } from './subtitle-label';

	/**
	 * Plays a video file from the opened folder: the browser streams it as it plays, the
	 * whole file is never read at once. In a table cell, its path only.
	 */
	let { f, parent, clamp }: ValueProps = $props();
	const src = $derived((f as VideoFormatted).data.src);

	const s = settings();
	const file = new FileBeside(s, () => (clamp ? undefined : src));
	const undecoded = $derived(undecodedPicture(parent));
	/** Holds the size its headers give, so the pane doesn't jump when the picture arrives. */
	const ratio = $derived.by(() => {
		const p = parent as Record<string, unknown> | undefined;
		return typeof p?.width === 'number' && typeof p.height === 'number'
			? `${p.width} / ${p.height}`
			: undefined;
	});
	/** Holds the player's MediaError code once it gave up: 0 when it gave none. */
	let failed = $state<number>();
	let noPicture = $state(false);
	$effect(() => {
		void src;
		failed = undefined;
		noPicture = false;
	});

	/** Says why the browser stopped: what it lacks, a damaged file, or the file gone mid-play. */
	const failure = $derived.by(() => {
		if (failed === undefined) return undefined;
		if (failed === MediaError.MEDIA_ERR_DECODE)
			return t('video.player.damaged');
		if (failed === MediaError.MEDIA_ERR_NETWORK)
			return t('video.player.readStopped');
		return undecoded
			? t('video.player.cantPlayPicture', { codec: undecoded })
			: t('video.player.cantPlay');
	});

	let player = $state<HTMLVideoElement>();
	const subtitleLabel = (
		track: SubtitleTrack,
		i: number,
		all: SubtitleTrack[]
	) => labelOf(s.format.locale, track, i, all);
	const subtitles = new PlayerSubtitles(
		() => file.blob,
		() => player,
		subtitleLabel
	);
	const percent = $derived(numberFormat(s.format.locale, { style: 'percent' }));
</script>

{#if clamp}
	<span class="au-video-path">{f.text}</span>
{:else}
	<div class="au-video">
		{#if file.failed}
			<p class="note">
				{t('video.player.readFailed', {
					path: src,
					reason: reasonOf(file.failed)
				})}
			</p>
		{:else if file.missing}
			<p class="note">{t('video.player.missing', { path: src })}</p>
		{:else}
			<!-- Makes a new <video> per file: the subtitle tracks added to one stay on it. -->
			{#key file.url}
				<!-- Its captions are the file's own subtitles, added as tracks once read (PlayerSubtitles). -->
				<!-- svelte-ignore a11y_media_has_caption -->
				<video
					bind:this={player}
					controls
					preload="metadata"
					src={file.url}
					style:aspect-ratio={ratio}
					onerror={() => (failed = player?.error?.code ?? 0)}
					onloadedmetadata={(e) =>
						(noPicture = e.currentTarget.videoWidth === 0)}
				></video>
			{/key}
			{#if subtitles.loading}
				<p
					class="note"
					role="status"
				>
					{subtitles.loading.share === undefined
						? t('video.player.subtitlesLoading')
						: t('video.player.subtitlesReading', {
								done: percent.format(subtitles.loading.share)
							})}
				</p>
			{:else if subtitles.failed}
				<p
					class="note"
					role="status"
				>
					{t('video.player.subtitlesFailed')}
				</p>
			{/if}
			{#if failure}
				<p
					class="note"
					role="status"
				>
					{failure}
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
