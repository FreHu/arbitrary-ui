<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	import { onDestroy, tick } from 'svelte';
	import type { Peaks, Sound } from '../infer/sounds';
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
	import { isBuilt } from '@arbitrary-ui/viewer/render/built-address';
	import { enclosingWebImages } from '@arbitrary-ui/viewer/render/web-images.svelte.ts';
	import { AsyncValue } from '@arbitrary-ui/viewer/render/async-value.svelte.ts';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { playbackNearby, queueNearby, type Queue } from './playback.svelte';
	import { player } from './player.svelte';
	import { shaderNearby } from './shader-nearby';
	import { fileKey, inlineKey, keepPeaks, knownPeaks } from './peaks-cache';
	import LyricText from './LyricText.svelte';
	import QualityButton from './QualityButton.svelte';
	import { failureTitle, mediaFailure, type PlayFailure } from './play-failure';
	import { localFileTitle } from '@arbitrary-ui/viewer/render/local-file-note';

	let {
		sound,
		caption,
		stage = false,
		heading,
		named = false,
		queue: given
	}: {
		sound: Sound;
		caption: string;
		/** The whole document is this sound (an opened .mp3): drawn across the page, large. */
		stage?: boolean;
		/** Holds its title and artist, when the data says: what a full-screen picture names. */
		heading?: string;
		/** Marks it as named above (a music block's title): the caption shows only to say what went wrong. */
		named?: boolean;
		/** The page's player plays it, for a page that hands it over itself (a music block). */
		queue?: Queue;
	} = $props();

	/**
	 * Past this the clip just plays: decoding reads the whole file into memory first. A 156 MB FLAC
	 * decodes in 1.5 s (see decode); a long recording can be bigger still.
	 */
	const MAX_DECODE = 400 * 1024 * 1024;

	/** Is set in a playlist when this track's sound plays across the page. */
	const nearQueue = queueNearby();
	const queue = $derived(given ?? (stage ? nearQueue : undefined));
	/** Holds the track the page's player plays: shown here, played by it, not by an <audio> of its own. */
	const shared = $derived(queue?.playing ? player : undefined);

	let own = $state<HTMLAudioElement>();
	const el = $derived(shared ? shared.el : own);
	let box = $state<HTMLElement>();
	let ownPlaying = $state(false);
	let ownTime = $state(0);
	let ownDuration = $state(NaN);
	const playing = $derived(shared ? shared.playback.playing : ownPlaying);
	const time = $derived(shared ? shared.playback.time : ownTime);
	const duration = $derived(shared ? shared.playback.duration : ownDuration);
	let ownAnalyser = $state.raw<AnalyserNode>();
	const analyser = $derived(shared ? shared.analyser : ownAnalyser);
	/**
	 * A link plays from where it lives, never downloaded (the page may load media from the web,
	 * not fetch data from it): only audio in the data, or in a file beside it, is drawn. Said
	 * once a link has played.
	 */
	let playedLink = $state(false);
	/** In a table cell a spectrogram opening under the clip would make the row jump. */
	const inCell = $derived(!!box?.closest('td, th'));

	const s = settings();
	const images = enclosingWebImages();
	/** A table's clip beside the data waits for its first play: a page of them isn't all read. */
	let wanted = $state(false);
	let playWhenRead = false;
	const beside = new FileBeside(s, () =>
		sound.local && (wanted || !inCell) ? sound.src : undefined
	);
	/** Holds the waveform: of audio in the data, its bytes from its data: or blob: URL; of a file beside the data, once read. */
	const drawn = new AsyncValue(
		() => {
			const src = sound.src;
			if (sound.inline)
				return draw(inlineKey(src), async () =>
					(await fetch(src)).arrayBuffer()
				);
			const b = beside.blob;
			return b && draw(fileKey(src, b), () => b.arrayBuffer());
		},
		// The last waveform stays while the same one is looked up again: the block drawn again as its text changes.
		{ keep: true, report: false }
	);
	const peaks = $derived(drawn.current);
	const onWeb = $derived(!sound.inline && !sound.local);
	// Known to the page while it shows: one question then names the sites of all its sounds.
	images?.hold(() =>
		onWeb && isBuilt(s, sound.src)
			? [{ url: sound.src, built: true, sound: true }]
			: []
	);
	/** Marks a sound on the web the reader agreed to load: until then the <audio> has nothing to fetch. */
	let webAllowed = $state(false);
	/** Picks what the <audio> plays: the sound itself, the copy read from beside the data, or nothing yet. */
	const src = $derived.by(() => {
		if (sound.local) return beside.url;
		return onWeb && !webAllowed ? undefined : sound.src;
	});
	/** Its bytes are at hand (in the data, or read from beside it): drawn, and heard by the analyser. */
	const readable = $derived(sound.inline || !!beside.url);

	/** Says why its own <audio> couldn't play: its media error, else what play() rejected with. */
	let ownFailure = $state.raw<PlayFailure>();
	const failure = $derived(shared ? shared.failure : ownFailure);
	const failed = $derived(!!failure);
	/** Is true when it is named above and nothing is wrong: no caption in its row. */
	const quiet = $derived(
		named && !beside.missing && !beside.failed && !failed && !playedLink
	);

	/** Says why there's nothing to draw: a file not in the folder or unreadable, why it didn't play, or a link played from where it lives. */
	const captionTitle = $derived.by(() => {
		const local = localFileTitle(s, sound.src, beside);
		if (local) return local;
		if (failure) return failureTitle(s, failure, sound.src, onWeb);
		if (playedLink) return t('music.linkTitle');
		return undefined;
	});

	const playback = { stop: () => own?.pause() };
	/** Holds a visualizer the music block around it names, to pick over its picture. */
	const nearShader = shaderNearby();
	const shader = $derived(nearShader());
	const total = $derived(peaks?.duration ?? duration);
	/** Holds the sibling fields following this sound: synchronized lyrics. */
	const nearby = playbackNearby();
	const seekHere = (seconds: number) => {
		if (shared) return shared.seek(seconds);
		if (!own) return;
		own.currentTime = seconds;
		ownTime = seconds;
		if (own.paused) inBackground(toggle(), own);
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
	/** Marks where the lyrics' lines start, as ticks on the waveform. */
	const marks = $derived(
		nearby && Number.isFinite(total) && total > 0
			? nearby.lines.filter((l) => l.text).map((l) => l.time / total)
			: []
	);
	const sung = $derived(nearby?.lines[nearby.current]);

	/** Gets the waveform under `key`: drawn before, or read with `bytes` and decoded now. */
	async function draw(
		key: string,
		bytes: () => Promise<ArrayBuffer>
	): Promise<Peaks | undefined> {
		const had = knownPeaks(key);
		if (had) return had;
		const b = await bytes();
		if (b.byteLength > MAX_DECODE) return undefined;
		try {
			const made = peaksFromBuffer(await decode(b));
			keepPeaks(key, made);
			return made;
		} catch {
			// Undecodable here (an unsupported codec): it may still play.
			return undefined;
		}
	}

	// A play asked for before the file was read starts once it is.
	$effect(() => {
		if (!beside.url || !playWhenRead || !own) return;
		playWhenRead = false;
		connect();
		void own.play().catch(() => {});
	});
	// The player's picture, once its sound is at hand here too.
	$effect(() => {
		if (shared && readable) shared.connect();
	});

	let wired: HTMLAudioElement | undefined;
	function connect() {
		// A link's sound comes from another origin: the analyser would hear only silence.
		if (!own || wired === own || !readable) return;
		try {
			const ctx = audioContext();
			const a = spectrumTap(ctx);
			ctx.createMediaElementSource(own).connect(a).connect(ctx.destination);
			wired = own;
			ownAnalyser = a;
		} catch {
			// Already wired elsewhere or blocked: play without the spectrogram.
		}
	}

	async function toggle() {
		if (shared) return shared.toggle();
		// A playlist's track: the page's player takes the songs from here.
		if (queue) return queue.start();
		const el = own;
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
			if (!(await mayLoad(s, sound.src, { near: box, images }))) return;
			webAllowed = true;
			await tick();
		}
		ownFailure = undefined;
		connect();
		try {
			await el.play();
			if (onWeb) playedLink = true;
		} catch (e) {
			// Paused or replaced before it started is no failure.
			if (!(e instanceof DOMException && e.name === 'AbortError')) {
				ownFailure = mediaFailure(el, e);
				releasePlayback(playback);
			}
		}
	}

	/** Reads the sound's bytes, for its quality check: from the data, or from the file beside it. */
	async function readBytes(): Promise<ArrayBuffer> {
		if (beside.blob) return beside.blob.arrayBuffer();
		return (await fetch(sound.src)).arrayBuffer();
	}

	function seek(f: number) {
		if (!el || !Number.isFinite(el.duration)) return;
		if (shared) shared.seek(f * el.duration);
		else el.currentTime = f * el.duration;
	}

	// The page's player plays on without the page.
	onDestroy(() => {
		own?.pause();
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
			{@attach tooltip(() => captionTitle)}
		>
			{#if beside.missing}{t('music.notThere', { caption })}
			{:else if failed || beside.failed}{t('music.couldNotPlay', { caption })}
			{:else if playedLink}{t('music.noWaveform', { caption })}
			{:else}{caption}{/if}
		</span>
	{/snippet}
	{#if stage}
		<!-- Shows, on the page-wide player, what's playing and where, over the waveform, which then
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
			{#if !quiet}{@render captionText()}{/if}
		{/if}
	</div>
	<!-- Shows the lyric line being sung. Its room is kept while there are lyrics, so the spectrogram
	     doesn't jump between lines. -->
	{#if nearby?.lines.length}
		<p class="au-sung sung">
			{#if sung}<LyricText
					line={sung}
					time={nearby.time}
				/>{/if}
		</p>
	{/if}
	<!-- Stays open from the first play on; it holds the last picture while stopped. -->
	{#if analyser && !inCell}
		<SoundPicture
			{analyser}
			running={playing}
			tall={stage}
			caption={heading ?? caption}
			line={sung}
			next={nearby?.lines[nearby.current + 1]}
			time={nearby?.time ?? time}
			{shader}
		/>
	{/if}
	<!-- The whole document is this song: whether it is the quality it claims. -->
	{#if stage && readable}
		<QualityButton
			read={readBytes}
			src={sound.src}
		/>
	{/if}
	{#if !shared}
		<audio
			bind:this={own}
			{src}
			preload={readable ? 'auto' : 'none'}
			onplay={() => (ownPlaying = true)}
			onerror={() => own && (ownFailure = mediaFailure(own))}
			onpause={() => (ownPlaying = false)}
			onended={() => {
				ownPlaying = false;
				releasePlayback(playback);
			}}
			ontimeupdate={() => (ownTime = own?.currentTime ?? 0)}
			onloadedmetadata={() => (ownDuration = own?.duration ?? NaN)}
		></audio>
	{/if}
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
			font-weight: var(--weight-medium);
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
