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

	/** Log frequency axis up to all the playback rate holds, so an encoder's cutoff shows; guides mark where the ear splits lows, mids and highs. */
	const LO = 40;
	const HI = $derived(analyser.context.sampleRate / 2);
	const GUIDES = [200, 2000];
	/** Scroll speed by the clock, not the frame rate: a 144 Hz screen shows the same picture as a 60 Hz one. */
	const PX_PER_SECOND = 60;
	const MAX_GAP_MS = 200;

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
		const rows = Array.from({ length: c.height }, (_, y) => {
			const f = LO * Math.pow(HI / LO, 1 - y / c.height);
			return Math.min(bins.length - 1, Math.round((f / HI) * bins.length));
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
		let last = performance.now();
		let owed = 0;
		const tick = (now: number) => {
			// A long gap (hidden tab, throttled frames) is a pause: catching up would smear one moment wide.
			const gap = now - last;
			owed += gap > MAX_GAP_MS ? 1 : (gap / 1000) * PX_PER_SECOND;
			last = now;
			const n = Math.floor(owed);
			owed -= n;
			if (n > 0) {
				analyser.getByteFrequencyData(bins);
				// Scroll left; the newest moment fills the right-hand columns.
				g.drawImage(c, -n, 0);
				const x = c.width - n;
				for (let y = 0; y < c.height; y++) {
					g.fillStyle = colour(bins[rows[y]] / 255);
					g.fillRect(x, y, n, 1);
				}
				g.fillStyle = 'rgba(125, 211, 252, 0.5)';
				for (const y of guides) g.fillRect(x, y, n, 1);
			}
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
	<span class="axis-label hz top">{Math.round(HI / 1000)} kHz</span>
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
