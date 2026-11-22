<script lang="ts">
	import { t } from '../i18n/index';
	import { MAX_PIXELS, ShaderRun, type ShaderProblem } from './shader';
	import SoundFrame from './SoundFrame.svelte';
	import { runFrames, sizeCanvas, type SoundFrameProps } from './sound-frame';

	/** Draws a visualizer the reader wrote, as a fragment shader (see shader.ts), while the sound plays. */
	let {
		analyser,
		code,
		name,
		running = true,
		tall = false,
		full = false
	}: SoundFrameProps & {
		code: string;
		/** Holds its file's name, for its messages. */
		name: string;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let run = $state.raw<ShaderRun>();
	let lost = $state(false);
	/** Holds the frames a second while it plays, measured. */
	let fps = $state<number>();
	const problem = $derived<ShaderProblem | undefined>(
		lost ? { kind: 'lost' } : run?.problem
	);

	$effect(() => {
		const c = canvas;
		if (!c) return;
		// The screen's density, capped: a shader's cost grows with its pixels.
		sizeCanvas(c, devicePixelRatio || 1, MAX_PIXELS);
		const r = new ShaderRun(c, code, analyser);
		run = r;
		// The browser takes the GPU back from a shader too heavy to finish its frames.
		const onLost = () => (lost = true);
		c.addEventListener('webglcontextlost', onLost);
		return () => {
			c.removeEventListener('webglcontextlost', onLost);
			r.dispose();
		};
	});

	$effect(() => {
		const r = run;
		if (!running || !r || r.problem || lost) return;
		// Frames counted over half a second: the rate the browser could keep, which a heavy shader
		// pulls under the screen's own.
		let counted = 0;
		let since = 0;
		const stop = runFrames((seconds) => {
			r.draw(seconds);
			const now = performance.now();
			if (!since) since = now;
			else counted++;
			if (now - since >= 500) {
				fps = Math.round((counted * 1000) / (now - since));
				counted = 0;
				since = now;
			}
		});
		return () => {
			stop();
			fps = undefined;
		};
	});
</script>

<SoundFrame
	bind:canvas
	class="au-visualizer au-shader"
	data-visual="shader"
	{tall}
	{full}
>
	{#if fps !== undefined && canvas}
		<!-- Shows what it costs this machine, and the size it's drawn at before stretching. -->
		<p class="au-shader-fps fps readout">
			{t('music.shader.fps', {
				fps,
				width: canvas.width,
				height: canvas.height
			})}
		</p>
	{/if}
	{#if problem}
		<div class="problem">
			{#if problem.kind === 'compile'}
				<p>{t('music.shader.compile', { name })}</p>
				<pre>{problem.log.trim()}</pre>
			{:else if problem.kind === 'lost'}
				<p>{t('music.shader.lost', { name })}</p>
			{:else}
				<p>{t('music.shader.unavailable', { name })}</p>
			{/if}
		</div>
	{/if}
</SoundFrame>

<style>
	@layer reset, base, components;
	@layer components {
		.fps {
			pointer-events: none;
			position: absolute;
			left: 0.5rem;
			bottom: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: color-mix(in oklab, var(--color-white) 60%, transparent);
			text-shadow: 0 1px 3px rgb(0 0 0 / 0.8);
		}
		.problem {
			position: absolute;
			inset: 0;
			overflow: auto;
			padding: 0.5rem 0.75rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: color-mix(in oklab, var(--color-white) 80%, transparent);
			pre {
				margin-top: 0.25rem;
				font-family: var(--font-mono);
				white-space: pre-wrap;
			}
		}
	}
</style>
