<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	import { onDestroy, tick } from 'svelte';
	import type { Peaks, Sound } from '../infer/audio';
	import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';
	import { t } from '../i18n/index';
	import {
		audioContext,
		claimPlayback,
		decode,
		peaksFromBuffer,
		releasePlayback,
		spectrumTap
	} from './audio';
	import IconPause from '~icons/lucide/pause';
	import IconPlay from '~icons/lucide/play';
	import ClockTime from './ClockTime.svelte';
	import PlayButton from './PlayButton.svelte';
	import SoundPicture from './SoundPicture.svelte';
	import Waveform from './Waveform.svelte';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { mayLoad } from '@arbitrary-ui/viewer/render/web-media';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { playbackNearby, queueNearby } from './playback.svelte';
	import LyricText from './LyricText.svelte';
	import QualityButton from './QualityButton.svelte';

	let {
		sound,
		caption,
		stage = false,
		heading
	}: {
		sound: Sound;
		caption: string;
		/** The whole document is this sound (an opened .mp3): drawn across the page, large. */
		stage?: boolean;
		/** Its title and artist, when the data says: what a full-screen picture names. */
		heading?: string;
	} = $props();

	/**
	 * Past this the clip just plays: decoding reads the whole file into memory first. A 156 MB FLAC
	 * decodes in 1.5 s (see decode); a long recording can be bigger still.
	 */
	const MAX_DECODE = 400 * 1024 * 1024;

	let el = $state<HTMLAudioElement>();
	let box = $state<HTMLElement>();
	let playing = $state(false);
	let time = $state(0);
	let duration = $state(NaN);
	let peaks = $state.raw<Peaks>();
	let analyser = $state.raw<AnalyserNode>();
	/**
	 * A link plays from where it lives, never downloaded (the page may load media from the web,
	 * not fetch data from it): only audio in the data, or in a file beside it, is drawn. Said
	 * once a link has played.
	 */
	let playedLink = $state(false);
	let fetched = false;
	/** In a table cell a spectrogram opening under the clip would make the row jump. */
	const inCell = $derived(!!box?.closest('td'));

	const s = settings();
	/** A table's clip beside the data waits for its first play: a page of them isn't all read. */
	let wanted = $state(false);
	let playWhenRead = false;
	const beside = new FileBeside(s, () =>
		sound.local && (wanted || !inCell) ? sound.src : undefined
	);
	const onWeb = $derived(!sound.inline && !sound.local);
	/** A sound on the web the reader agreed to load: until then the <audio> has nothing to fetch. */
	let webAllowed = $state(false);
	/** What the <audio> plays: the sound itself, the copy read from beside the data, or nothing yet. */
	const src = $derived.by(() => {
		if (sound.local) return beside.url;
		return onWeb && !webAllowed ? undefined : sound.src;
	});
	/** Its bytes are at hand (in the data, or read from beside it): drawn, and heard by the analyser. */
	const readable = $derived(sound.inline || !!beside.url);

	/** It couldn't play: a link that's gone, a format the browser can't read. */
	let failed = $state(false);

	/** Why there's nothing to draw: a file not in the folder, or a link played from where it lives. */
	const captionTitle = $derived.by(() => {
		if (beside.missing) return appT('value.localMissing', { path: sound.src });
		if (beside.failed)
			return appT('value.localUnreadable', {
				path: sound.src,
				reason: beside.failed
			});
		if (failed) return t('music.couldNotPlayTitle', { src: sound.src });
		if (playedLink) return t('music.linkTitle');
		return undefined;
	});

	const playback = { stop: () => el?.pause() };
	const total = $derived(peaks?.duration ?? duration);
	/** Sibling fields following this sound: synchronized lyrics. */
	const nearby = playbackNearby();
	const seekHere = (seconds: number) => {
		if (!el) return;
		el.currentTime = seconds;
		time = seconds;
		if (el.paused) inBackground(toggle(), el);
	};
	// Given back when this player goes, so lyrics left beside no sound stop offering to play.
	$effect(() => {
		if (!nearby) return;
		nearby.seek = seekHere;
		return () => {
			if (nearby.seek === seekHere) nearby.seek = undefined;
		};
	});
	$effect(() => {
		if (!nearby) return;
		nearby.playing = playing;
		nearby.duration = total;
	});
	$effect(() => {
		if (nearby) nearby.time = time;
	});
	// While playing, every frame: timeupdate comes four times a second, too coarse for words.
	$effect(() => {
		if (!nearby || !playing || !el) return;
		const audio = el;
		let frame = 0;
		const tick = () => {
			nearby.time = audio.currentTime;
			frame = requestAnimationFrame(tick);
		};
		tick();
		return () => cancelAnimationFrame(frame);
	});
	/** Where the lyrics' lines start, as ticks on the waveform. */
	const marks = $derived(
		nearby && Number.isFinite(total) && total > 0
			? nearby.lines.filter((l) => l.text).map((l) => l.time / total)
			: []
	);
	const sung = $derived(nearby?.lines[nearby.current]);

	async function draw(b: ArrayBuffer) {
		if (b.byteLength <= MAX_DECODE)
			try {
				peaks = peaksFromBuffer(await decode(b));
			} catch {
				// Undecodable here (an unsupported codec): it may still play.
			}
	}

	// Audio in the data: its bytes from its data: or blob: URL.
	$effect(() => {
		if (!sound.inline || fetched) return;
		fetched = true;
		fetch(sound.src)
			.then((r) => r.arrayBuffer())
			.then(draw)
			.catch(() => {});
	});
	// A file beside the data, once read.
	$effect(() => {
		const b = beside.blob;
		if (b)
			b.arrayBuffer()
				.then(draw)
				.catch(() => {});
	});
	// A play asked for before the file was read starts once it is.
	$effect(() => {
		if (!beside.url || !playWhenRead || !el) return;
		playWhenRead = false;
		connect();
		void el.play().catch(() => {});
	});

	let wired: HTMLAudioElement | undefined;
	function connect() {
		// A link's sound comes from another origin: the analyser would hear only silence.
		if (!el || wired === el || !readable) return;
		try {
			const ctx = audioContext();
			const a = spectrumTap(ctx);
			ctx.createMediaElementSource(el).connect(a).connect(ctx.destination);
			wired = el;
			analyser = a;
		} catch {
			// Already wired elsewhere or blocked: play without the spectrogram.
		}
	}

	async function toggle() {
		if (!el) return;
		if (!el.paused) {
			el.pause();
			return;
		}
		claimPlayback(playback);
		if (sound.local && !beside.url) {
			if (beside.missing || beside.failed) return;
			wanted = true;
			playWhenRead = true;
			return;
		}
		if (onWeb && !webAllowed) {
			if (!(await mayLoad(s, sound.src, 'sound'))) return;
			webAllowed = true;
			await tick();
		}
		failed = false;
		connect();
		try {
			await el.play();
			if (onWeb) playedLink = true;
		} catch (e) {
			// Paused or replaced before it started is no failure.
			if (!(e instanceof DOMException && e.name === 'AbortError')) {
				failed = true;
				releasePlayback(playback);
			}
		}
	}

	/** In a playlist, set when this track's sound plays across the page. */
	const nearQueue = queueNearby();
	const queue = $derived(stage ? nearQueue : undefined);
	let started = false;
	$effect(() => {
		if (!el || started || !queue?.autoplay) return;
		started = true;
		inBackground(toggle());
	});

	/** The sound's bytes, for its quality check: from the data, or from the file beside it. */
	async function readBytes(): Promise<ArrayBuffer> {
		if (beside.blob) return beside.blob.arrayBuffer();
		return (await fetch(sound.src)).arrayBuffer();
	}

	function seek(f: number) {
		if (el && Number.isFinite(el.duration)) el.currentTime = f * el.duration;
	}

	onDestroy(() => {
		el?.pause();
		releasePlayback(playback);
	});
</script>

<div
	class={[
		'au-audio clip',
		stage && 'stage',
		!stage && analyser && !inCell && 'wide'
	]}
	bind:this={box}
>
	{#snippet clockText()}
		<span class="clock readout">
			{#if playing || time > 0}<ClockTime
					seconds={time}
					of={total}
				/>{:else}<ClockTime seconds={total} />{/if}
		</span>
	{/snippet}
	{#snippet captionText()}
		<span
			class="caption"
			use:tooltip={captionTitle}
		>
			{#if beside.missing}{t('music.notInFolder', { caption })}
			{:else if failed || beside.failed}{t('music.couldNotPlay', { caption })}
			{:else if playedLink}{t('music.noWaveform', { caption })}
			{:else}{caption}{/if}
		</span>
	{/snippet}
	{#if stage}
		<!-- On the page-wide player, what's playing and where, over the waveform, which then
		     gets the row to itself. Indented past the play button, to start where it does. -->
		<div class="heading">
			{@render captionText()}
			{@render clockText()}
		</div>
	{/if}
	<div class="row">
		<PlayButton
			icon={playing ? IconPause : IconPlay}
			label={playing ? t('music.pause') : t('music.play')}
			title={sound.inline ? caption : sound.src}
			onclick={startInBackground(toggle)}
		/>
		{#if peaks}
			<Waveform
				{peaks}
				progress={Number.isFinite(duration) && duration ? time / duration : 0}
				{marks}
				class="track"
				onseek={seek}
			/>
		{/if}
		{#if !stage}
			{@render clockText()}
			{@render captionText()}
		{/if}
	</div>
	<!-- The lyric line being sung. Its room is kept while there are lyrics, so the spectrogram
	     doesn't jump between lines. -->
	{#if nearby?.lines.length}
		<p class="au-sung sung">
			{#if sung}<LyricText
					line={sung}
					time={nearby.time}
				/>{/if}
		</p>
	{/if}
	<!-- Open from the first play on; it holds the last picture while stopped. -->
	{#if analyser && !inCell}
		<SoundPicture
			{analyser}
			running={playing}
			tall={stage}
			caption={heading ?? caption}
			line={sung}
			next={nearby?.lines[nearby.current + 1]}
			time={nearby?.time ?? time}
		/>
	{/if}
	<!-- The whole document is this song: whether it is the quality it claims. -->
	{#if stage && readable}
		<QualityButton
			read={readBytes}
			src={sound.src}
		/>
	{/if}
	<audio
		bind:this={el}
		{src}
		preload={readable ? 'auto' : 'none'}
		onplay={() => (playing = true)}
		onerror={() => (failed = true)}
		onpause={() => (playing = false)}
		onended={() => {
			playing = false;
			releasePlayback(playback);
			queue?.ended();
		}}
		ontimeupdate={() => (time = el?.currentTime ?? 0)}
		onloadedmetadata={() => (duration = el?.duration ?? NaN)}
	></audio>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.clip {
			display: inline-flex;
			flex-direction: column;
			gap: 0.375rem;
			min-width: 0;
			max-width: 100%;
			&.stage {
				display: flex;
				width: 100%;
				gap: 0.75rem;
			}
			&.wide {
				width: min(100%, 28rem);
			}
		}
		.clock {
			flex-shrink: 0;
			white-space: nowrap;
		}
		.caption {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.heading {
			display: flex;
			align-items: baseline;
			justify-content: space-between;
			gap: 0.75rem;
			min-width: 0;
			padding-left: 2.25rem;
		}
		.row {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			min-width: 0;
		}
		.row :global(.au-waveform.track) {
			flex: 1;
			min-width: 0;
		}
		.stage .row :global(.au-waveform.track) {
			width: auto;
			height: 6rem;
		}
		.sung {
			min-height: 1.5em;
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
			font-weight: 500;
			color: var(--color-ink);
		}
		.stage .sung {
			padding-left: 2.25rem;
			text-align: center;
			font-size: var(--text-2xl);
			line-height: var(--text-2xl--line-height);
		}
	}
</style>
