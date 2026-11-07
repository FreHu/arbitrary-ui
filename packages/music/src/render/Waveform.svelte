<script lang="ts">
	import type { Peaks } from '../infer/audio';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { drawPeaks } from './audio';
	import { watchSize } from '@arbitrary-ui/viewer/render/canvas';

	let {
		peaks,
		progress = 0,
		marks = [],
		class: cls = 'h-8 w-48',
		onseek
	}: {
		peaks: Peaks;
		/** 0…1 of the way through; that part draws in the played colour. */
		progress?: number;
		/** 0…1 places to tick along the bottom: where lyric lines start. */
		marks?: number[];
		class?: string;
		onseek?: (fraction: number) => void;
	} = $props();

	let box = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	/** Bumped when the size or theme changes, so the drawing follows. */
	let redraw = $state(0);

	$effect(() => {
		if (box) return watchSize(box, () => redraw++);
	});

	$effect(() => {
		void redraw;
		if (canvas) drawPeaks(canvas, peaks, progress, marks);
	});

	function seek(e: MouseEvent) {
		if (!onseek || !box) return;
		const r = box.getBoundingClientRect();
		onseek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
	}
</script>

{#snippet surface()}
	<canvas
		bind:this={canvas}
		class="absolute inset-0 size-full text-accent [--rest:var(--color-neutral-300)] dark:[--rest:var(--color-neutral-600)]"
		aria-hidden="true"
	></canvas>
{/snippet}

{#if onseek}
	<button
		bind:this={box}
		class="au-waveform relative block shrink-0 {cls}"
		aria-label={t('audio.seek')}
		onclick={seek}
	>
		{@render surface()}
	</button>
{:else}
	<div
		bind:this={box}
		class="au-waveform relative block shrink-0 {cls}"
	>
		{@render surface()}
	</div>
{/if}
