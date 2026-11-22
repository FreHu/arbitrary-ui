<script lang="ts">
	import type { QualityAnalysis } from '../infer/quality';
	import { t } from '../i18n/index';
	import { heat } from './audio';
	import { kHz } from './quality-words';
	import SoundFrame from './SoundFrame.svelte';

	/**
	 * Draws the whole track as a spectrogram: time across, frequency up from 0 to the file's Nyquist
	 * frequency on a linear scale, where encoders' cutoffs stand apart; the wall marked.
	 */
	let {
		analysis,
		locale
	}: { analysis: QualityAnalysis; locale: string | undefined } = $props();

	let canvas = $state<HTMLCanvasElement>();
	const top = $derived(analysis.sampleRate / 2);
	/** Lists lines every 2 kHz, or 5 for a hi-res file, labelled. */
	const ticks = $derived.by(() => {
		const step = top > 30000 ? 5000 : 2000;
		const out: number[] = [];
		for (let hz = step; hz < top - step / 2; hz += step) out.push(hz);
		return out;
	});
	const at = (hz: number) => `${(100 * (1 - hz / top)).toFixed(2)}%`;

	$effect(() => {
		const c = canvas;
		const g = c?.getContext('2d');
		if (!c || !g) return;
		const { width, height, image } = analysis;
		c.width = width;
		c.height = height;
		const out = g.createImageData(width, height);
		for (let col = 0; col < width; col++)
			for (let row = 0; row < height; row++) {
				const [r, gr, b] = heat(image[col * height + row] / 255);
				const p = (row * width + col) * 4;
				out.data[p] = r;
				out.data[p + 1] = gr;
				out.data[p + 2] = b;
				out.data[p + 3] = 255;
			}
		g.putImageData(out, 0, 0);
	});
</script>

<SoundFrame
	bind:canvas
	tag="figure"
	class="au-quality-picture picture"
	tall
	role="img"
	aria-label={t('music.quality.picture', { top: kHz(top, locale) })}
>
	{#each ticks as hz (hz)}
		<span
			class="tick"
			style:top={at(hz)}
			aria-hidden="true"
		>
			<span class="axis-label">{kHz(hz, locale)}</span>
		</span>
	{/each}
	{#if analysis.wall}
		<span
			class="wall"
			style:top={at(analysis.wall.hz)}
			aria-hidden="true"
		>
			<span class="axis-label">{kHz(analysis.wall.hz, locale)}</span>
		</span>
	{/if}
</SoundFrame>

<style>
	@layer reset, base, components;
	@layer components {
		:global(.au-quality-picture > canvas) {
			width: 100%;
			height: 100%;
			image-rendering: pixelated;
		}
		.tick,
		.wall {
			position: absolute;
			left: 0;
			right: 0;
			border-top: 1px solid rgb(255 255 255 / 0.12);
			pointer-events: none;
			/* Sits on a dark chip: over a loud stretch the picture behind is as bright as any text. */
			& > .axis-label {
				position: absolute;
				left: 0.375rem;
				bottom: 1px;
				padding-inline: 0.25rem;
				border-radius: var(--radius-sm);
				background-color: color-mix(in srgb, var(--sound-bg) 75%, transparent);
				color: rgb(231 229 228);
			}
		}
		.wall {
			border-top: 1px dashed rgb(var(--sound-accent) / 0.9);
			& > .axis-label {
				left: auto;
				right: 0.375rem;
				color: rgb(var(--sound-accent));
			}
		}
	}
</style>
