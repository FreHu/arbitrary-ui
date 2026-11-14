<script lang="ts">
	let {
		analyser,
		running = true,
		tall = false,
		full = false
	}: {
		analyser: AnalyserNode;
		/** Scrolls while true; stopped, the picture stays as it was. */
		running?: boolean;
		/** The whole document: room to see the notes. */
		tall?: boolean;
		/** Filling the screen. */
		full?: boolean;
	} = $props();

	/** Log frequency axis, bottom to top; guide marks where the ear splits lows, mids and highs. */
	const LO = 40;
	const HI = 16000;
	const GUIDES = [200, 2000];

	let canvas = $state<HTMLCanvasElement>();

	/** Magma-like ramp on near-black: quiet is dark, loud runs red, orange, pale yellow. */
	function colour(v: number): string {
		if (v < 0.02) return '#100f0c';
		const r = Math.min(255, v * 320);
		const g = Math.min(255, Math.max(0, v - 0.42) * 460);
		const b = Math.min(255, v < 0.45 ? v * 300 : Math.max(0, (0.95 - v) * 340));
		return `rgb(${r},${g},${b})`;
	}

	/** Canvas, bins and the pixel-row → bin map, set up once so stopping keeps the picture. */
	const surface = $derived.by(() => {
		const c = canvas;
		const g = c?.getContext('2d');
		if (!c || !g) return undefined;
		c.width = c.clientWidth;
		c.height = c.clientHeight;
		g.fillStyle = '#100f0c';
		g.fillRect(0, 0, c.width, c.height);
		const bins = new Uint8Array(analyser.frequencyBinCount);
		const nyquist = analyser.context.sampleRate / 2;
		const rows = Array.from({ length: c.height }, (_, y) => {
			const f = LO * Math.pow(HI / LO, 1 - y / c.height);
			return Math.min(bins.length - 1, Math.round((f / nyquist) * bins.length));
		});
		const guides = GUIDES.map((hz) =>
			Math.round(c.height * (1 - Math.log(hz / LO) / Math.log(HI / LO)))
		);
		return {
			c,
			g,
			bins,
			rows,
			guides
		};
	});

	$effect(() => {
		if (!running || !surface) return;
		const { c, g, bins, rows, guides } = surface;
		let frame = 0;
		const tick = () => {
			analyser.getByteFrequencyData(bins);
			// Scroll a pixel left; the newest moment is the right-hand column.
			g.drawImage(c, -1, 0);
			const x = c.width - 1;
			for (let y = 0; y < c.height; y++) {
				g.fillStyle = colour(bins[rows[y]] / 255);
				g.fillRect(x, y, 1, 1);
			}
			g.fillStyle = 'rgba(125, 211, 252, 0.5)';
			for (const y of guides) g.fillRect(x, y, 1, 1);
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	});
</script>

<div class={['au-spectrogram sound-frame', full ? 'full' : tall && 'tall']}>
	<canvas
		bind:this={canvas}
		aria-hidden="true"
	></canvas>
	<span class="axis-label hz top">16 kHz</span>
	<span class="axis-label hz bottom">40 Hz</span>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.hz {
			pointer-events: none;
			position: absolute;
			left: 0.375rem;
			color: var(--color-faint);
			&.top {
				top: 0.25rem;
			}
			&.bottom {
				bottom: 0.25rem;
			}
		}
	}
</style>
