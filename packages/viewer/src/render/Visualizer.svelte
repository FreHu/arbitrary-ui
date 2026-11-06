<script lang="ts">
	import { createVisual, Listener, type VisualKind } from './visuals';

	let {
		analyser,
		kind,
		running = true,
		tall = false,
		full = false
	}: {
		analyser: AnalyserNode;
		kind: VisualKind;
		/** Moves while true; stopped, the last frame stays. */
		running?: boolean;
		tall?: boolean;
		/** Filling the screen. */
		full?: boolean;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	const listener = $derived(new Listener(analyser));
	const visual = $derived(createVisual(kind));

	$effect(() => {
		const c = canvas;
		const g = c?.getContext('2d');
		if (!c || !g) return;
		// Sized when the picture changes; a coarser one is scaled up smoothly by the browser.
		c.width = Math.max(1, Math.round(c.clientWidth * visual.scale));
		c.height = Math.max(1, Math.round(c.clientHeight * visual.scale));
		g.fillStyle = '#100f0c';
		g.fillRect(0, 0, c.width, c.height);
	});

	$effect(() => {
		const c = canvas;
		const g = c?.getContext('2d');
		if (!running || !c || !g) return;
		const v = visual;
		const l = listener;
		let frame = 0;
		const tick = (now: number) => {
			l.read(now);
			v.draw(g, c.width, c.height, l);
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	});
</script>

<div
	class={[
		'au-visualizer relative w-full overflow-hidden bg-[#100f0c]',
		full ? 'h-full' : 'rounded-md',
		!full && (tall ? 'h-72' : 'h-24')
	]}
	data-visual={kind}
>
	<canvas
		bind:this={canvas}
		class="absolute inset-0 size-full"
		aria-hidden="true"
	></canvas>
</div>
