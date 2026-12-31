<script
	lang="ts"
	module
>
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { oneOf } from '@arbitrary-ui/core/input/storage';
	import { picks } from '@arbitrary-ui/viewer/render/picks.svelte.ts';
	import { VISUALS, type VisualKind } from './visuals';

	const KINDS = ['spectrogram', ...VISUALS] as const;
	type Kind = 'spectrogram' | VisualKind | 'shader';
	const KEY = 'arbitrary-ui:sound-picture';
	/** A visualizer the reader wrote was picked on this page, not only remembered from a visit. */
	let shaderPickedHere = $state(false);
</script>

<script lang="ts">
	import type { LyricLine } from '../infer/lrc';
	import { t, type PlainKey } from '../i18n/index';
	import IconMaximize from '~icons/lucide/maximize';
	import IconMinimize from '~icons/lucide/minimize';
	import LyricText from './LyricText.svelte';
	import Spectrogram from './Spectrogram.svelte';
	import Visualizer from './Visualizer.svelte';
	import ShaderPicture from './ShaderPicture.svelte';

	/**
	 * Draws a playing sound's picture: its spectrogram, or one of the visualizations, picked over it.
	 * Full screen, the lyrics beside the sound are sung over it.
	 */
	let {
		analyser,
		running,
		tall,
		caption,
		line,
		next,
		time,
		shader
	}: {
		/** Holds a visualizer beside the sound (a music block's `.frag`): one more picture to pick. */
		shader?: { name: string; code: string };
		analyser: AnalyserNode;
		running: boolean;
		tall: boolean;
		/** Holds what's playing, named in a corner when full screen. */
		caption: string;
		/** Holds the lyric line being sung, and the one after it. */
		line?: LyricLine;
		next?: LyricLine;
		/** Holds the seconds into the sound, for lighting the line's words. */
		time: number;
	} = $props();

	const kept = picks();
	/** Holds one choice for every player on the page, remembered between visits. */
	const chosen = $derived<Kind>(
		oneOf(kept.get(KEY), [...KINDS, 'shader'] as const, 'spectrogram')
	);

	const reduceMotion =
		typeof matchMedia === 'function'
		&& matchMedia('(prefers-reduced-motion: reduce)').matches;
	/**
	 * Picks what shows: the choice, but a visualizer someone wrote may flash, so for a reader who asked
	 * for less motion it starts only when picked here, not from a choice remembered from a visit.
	 */
	const shown = $derived.by((): Kind => {
		if (chosen !== 'shader') return chosen;
		return shader && (shaderPickedHere || !reduceMotion)
			? 'shader'
			: 'spectrogram';
	});
	const kinds = $derived<Kind[]>(shader ? [...KINDS, 'shader'] : [...KINDS]);

	const LABELS: Record<Exclude<Kind, 'shader'>, PlainKey> = {
		spectrogram: 'music.spectrogram',
		bars: 'music.pictureBars',
		scope: 'music.pictureScope',
		tunnel: 'music.pictureTunnel',
		stars: 'music.pictureStars',
		birds: 'music.pictureBirds'
	};

	function pick(k: Kind) {
		if (k === 'shader') shaderPickedHere = true;
		kept.set(KEY, k);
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
		else if (box) inBackground(box.requestFullscreen(), box);
	}
</script>

<div
	bind:this={box}
	class={['au-sound-picture picture', full && 'full']}
>
	<!-- Draws it afresh at the new size when the screen fills or restores. -->
	{#key full}
		{#if shown === 'spectrogram'}
			<Spectrogram
				{analyser}
				{running}
				{tall}
				{full}
			/>
		{:else if shown === 'shader' && shader}
			<ShaderPicture
				{analyser}
				code={shader.code}
				name={shader.name}
				{running}
				{tall}
				{full}
			/>
		{:else if shown !== 'shader'}
			<Visualizer
				{analyser}
				kind={shown}
				{running}
				{tall}
				{full}
			/>
		{/if}
	{/key}
	{#if full}
		<p class="name">{caption}</p>
		{#if line || next}
			<div class="au-sung-full sung">
				<p class="line">
					{#if line}<LyricText
							{line}
							{time}
						/>{/if}
				</p>
				<p class="next">
					{next?.text ?? ''}
				</p>
			</div>
		{/if}
	{/if}
	<div
		class={['tools', full ? 'faint' : !tall && 'unseen']}
		role="group"
		aria-label={t('music.pictureGroup')}
	>
		{#each kinds as k (k)}
			<button
				class={['kind', shown === k && 'on']}
				aria-pressed={shown === k}
				onclick={() => pick(k)}
			>
				{k === 'shader' && shader
					? shader.name
					: t(LABELS[k as Exclude<Kind, 'shader'>])}
			</button>
		{/each}
		<button
			class="screen"
			aria-pressed={full}
			aria-label={full ? t('music.exitFullScreen') : t('music.fullScreen')}
			{@attach tooltip(() => (full ? undefined : t('music.fullScreen')))}
			onclick={toggleFull}
		>
			{#if full}
				<IconMinimize
					class="icon"
					aria-hidden="true"
				/>
			{:else}
				<IconMaximize
					class="icon"
					aria-hidden="true"
				/>
			{/if}
		</button>
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.picture {
			position: relative;
			&.full {
				width: 100%;
				height: 100%;
				background-color: var(--color-black);
			}
		}
		.name {
			position: absolute;
			top: 0.75rem;
			left: 1rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: color-mix(in oklab, var(--color-white) 70%, transparent);
		}
		.sung {
			--lyric-lit: color-mix(
				in oklab,
				var(--color-accent) 55%,
				var(--color-white)
			);
			pointer-events: none;
			position: absolute;
			inset-inline: 2rem;
			bottom: 12%;
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 0.75rem;
			text-align: center;
			text-shadow: 0 2px 12px rgb(0 0 0 / 0.9);
		}
		.line {
			min-height: 1.2em;
			font-size: var(--text-4xl);
			line-height: var(--text-4xl--line-height);
			font-weight: 600;
			color: var(--color-white);
			@media (width >= 64rem) {
				font-size: var(--text-6xl);
				line-height: var(--text-6xl--line-height);
			}
		}
		.next {
			min-height: 1.2em;
			font-size: var(--text-xl);
			line-height: var(--text-xl--line-height);
			color: color-mix(in oklab, var(--color-white) 50%, transparent);
			@media (width >= 64rem) {
				font-size: var(--text-3xl);
				line-height: var(--text-3xl--line-height);
			}
		}
		.tools {
			position: absolute;
			top: 0.25rem;
			right: 0.25rem;
			display: flex;
			align-items: center;
			gap: 0.125rem;
			padding: 0.125rem;
			border-radius: var(--radius-sm);
			background-color: color-mix(
				in oklab,
				var(--color-black) 40%,
				transparent
			);
			&.faint {
				opacity: 0.4;
			}
			&.unseen {
				opacity: 0;
			}
			&:focus-within {
				opacity: 1;
			}
			@media (hover: hover) {
				&.faint:hover,
				.picture:hover > &.unseen {
					opacity: 1;
				}
			}
		}
		.kind,
		.screen {
			border-radius: var(--radius-sm);
			color: color-mix(in oklab, var(--color-white) 60%, transparent);
			@media (hover: hover) {
				&:hover {
					color: var(--color-white);
				}
			}
		}
		.kind {
			padding: 0.125rem 0.375rem;
			font-size: 10px;
			&.on {
				background-color: color-mix(
					in oklab,
					var(--color-white) 20%,
					transparent
				);
				color: var(--color-white);
			}
		}
		.screen {
			padding: 0.25rem;
		}
		.screen :global(.icon) {
			width: 0.75rem;
			height: 0.75rem;
		}
	}
</style>
