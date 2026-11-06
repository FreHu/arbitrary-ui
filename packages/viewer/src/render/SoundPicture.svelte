<script
	lang="ts"
	module
>
	import { load, oneOf, save } from '@arbitrary-ui/core/input/storage';
	import { VISUALS, type VisualKind } from './visuals';

	const KINDS = ['spectrogram', ...VISUALS] as const;
	type Kind = 'spectrogram' | VisualKind;
	const KEY = 'arbitrary-ui:sound-picture';
	/** One choice for every player on the page, remembered between visits. */
	let chosen = $state<Kind>(oneOf(load(KEY), KINDS, 'spectrogram'));
</script>

<script lang="ts">
	import type { LyricLine } from '@arbitrary-ui/core/infer/lrc';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { MessageKey } from '@arbitrary-ui/core/i18n/index';
	import IconMaximize from '~icons/lucide/maximize';
	import IconMinimize from '~icons/lucide/minimize';
	import LyricText from './LyricText.svelte';
	import Spectrogram from './Spectrogram.svelte';
	import Visualizer from './Visualizer.svelte';

	/**
	 * A playing sound's picture: its spectrogram, or one of the visualizations, picked over it.
	 * Full screen, the lyrics beside the sound are sung over it.
	 */
	let {
		analyser,
		running,
		tall,
		caption,
		line,
		next,
		time
	}: {
		analyser: AnalyserNode;
		running: boolean;
		tall: boolean;
		/** What's playing, named in a corner when full screen. */
		caption: string;
		/** The lyric line being sung, and the one after it. */
		line?: LyricLine;
		next?: LyricLine;
		/** Seconds into the sound, for lighting the line's words. */
		time: number;
	} = $props();

	const LABELS: Record<Kind, MessageKey> = {
		spectrogram: 'audio.spectrogram',
		bars: 'audio.pictureBars',
		scope: 'audio.pictureScope',
		tunnel: 'audio.pictureTunnel',
		stars: 'audio.pictureStars',
		birds: 'audio.pictureBirds'
	};

	function pick(k: Kind) {
		chosen = k;
		save(KEY, k);
	}

	let box = $state<HTMLElement>();
	let full = $state(false);
	$effect(() => {
		const sync = () => (full = !!box && document.fullscreenElement === box);
		document.addEventListener('fullscreenchange', sync);
		return () => document.removeEventListener('fullscreenchange', sync);
	});
	function toggleFull() {
		if (full) void document.exitFullscreen().catch(() => {});
		else void box?.requestFullscreen().catch(() => {});
	}
</script>

<div
	bind:this={box}
	class={[
		'au-sound-picture group/picture relative',
		full && 'size-full bg-black'
	]}
>
	<!-- Drawn afresh at the new size when the screen fills or restores. -->
	{#key full}
		{#if chosen === 'spectrogram'}
			<Spectrogram
				{analyser}
				{running}
				{tall}
				{full}
			/>
		{:else}
			<Visualizer
				{analyser}
				kind={chosen}
				{running}
				{tall}
				{full}
			/>
		{/if}
	{/key}
	{#if full}
		<p class="absolute top-3 left-4 text-sm text-white/70">{caption}</p>
		{#if line || next}
			<div
				class="au-sung-full pointer-events-none absolute inset-x-8 bottom-[12%] flex flex-col items-center gap-3 text-center [text-shadow:0_2px_12px_rgb(0_0_0/0.9)]"
			>
				<p class="min-h-[1.2em] text-4xl font-semibold text-white lg:text-6xl">
					{#if line}<LyricText
							{line}
							{time}
							lit="text-accent-300"
						/>{/if}
				</p>
				<p class="min-h-[1.2em] text-xl text-white/50 lg:text-3xl">
					{next?.text ?? ''}
				</p>
			</div>
		{/if}
	{/if}
	<div
		class={[
			'absolute top-1 right-1 flex items-center gap-0.5 rounded bg-black/40 p-0.5',
			full
				? 'opacity-40 focus-within:opacity-100 hover:opacity-100'
				: !tall
					&& 'opacity-0 group-hover/picture:opacity-100 focus-within:opacity-100'
		]}
		role="group"
		aria-label={t('audio.pictureGroup')}
	>
		{#each KINDS as k (k)}
			<button
				class={[
					'rounded px-1.5 py-0.5 text-[10px]',
					chosen === k
						? 'bg-white/20 text-white'
						: 'text-white/60 hover:text-white'
				]}
				aria-pressed={chosen === k}
				onclick={() => pick(k)}
			>
				{t(LABELS[k])}
			</button>
		{/each}
		<button
			class="rounded p-1 text-white/60 hover:text-white"
			aria-pressed={full}
			aria-label={full ? t('audio.exitFullScreen') : t('audio.fullScreen')}
			title={full ? undefined : t('audio.fullScreenTitle')}
			onclick={toggleFull}
		>
			{#if full}
				<IconMinimize
					class="size-3"
					aria-hidden="true"
				/>
			{:else}
				<IconMaximize
					class="size-3"
					aria-hidden="true"
				/>
			{/if}
		</button>
	</div>
</div>
