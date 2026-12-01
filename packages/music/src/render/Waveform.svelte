<script lang="ts">
	import type { Peaks } from '../infer/sounds';
	import { t } from '../i18n/index';
	import { drawPeaks } from './audio';
	import { watchSize } from '@arbitrary-ui/viewer/render/canvas';

	let {
		peaks,
		progress = 0,
		marks = [],
		class: cls = '',
		onseek
	}: {
		peaks: Peaks;
		/** Holds 0…1 of the way through; that part draws in the played color. */
		progress?: number;
		/** Holds 0…1 places to tick along the bottom: where lyric lines start. */
		marks?: number[];
		/** Holds a class the caller sizes it by; it is 12rem by 2rem without one. */
		class?: string;
		onseek?: (fraction: number) => void;
	} = $props();

	let box = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	/** Counts up when the size or theme changes, so the drawing follows. */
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
		class="surface"
		aria-hidden="true"
	></canvas>
{/snippet}

{#if onseek}
	<button
		bind:this={box}
		class="au-waveform wave {cls}"
		aria-label={t('music.seek')}
		onclick={seek}
	>
		{@render surface()}
	</button>
{:else}
	<div
		bind:this={box}
		class="au-waveform wave {cls}"
	>
		{@render surface()}
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.wave {
			position: relative;
			display: block;
			flex-shrink: 0;
			width: 12rem;
			height: 2rem;
		}
		.surface {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			color: var(--color-accent);
			--rest: var(--color-line-strong);
		}
	}
</style>
