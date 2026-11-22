<script lang="ts">
	import SoundFrame from './SoundFrame.svelte';
	import { prepare2d, runFrames, type SoundFrameProps } from './sound-frame';
	import { createVisual, Listener, type VisualKind } from './visuals';

	let {
		analyser,
		kind,
		running = true,
		tall = false,
		full = false
	}: SoundFrameProps & { kind: VisualKind } = $props();

	let canvas = $state<HTMLCanvasElement>();
	const listener = $derived(new Listener(analyser));
	const visual = $derived(createVisual(kind));

	/** Holds the 2D context, sized when the picture changes; a coarser one is scaled up smoothly by the browser. */
	const surface = $derived(canvas && prepare2d(canvas, visual.scale));

	$effect(() => {
		const c = canvas;
		const g = surface;
		if (!running || !c || !g) return;
		const v = visual;
		const l = listener;
		return runFrames((seconds) => {
			l.read(seconds);
			v.draw(g, c.width, c.height, l);
		});
	});
</script>

<SoundFrame
	bind:canvas
	class="au-visualizer"
	data-visual={kind}
	{tall}
	{full}
/>
