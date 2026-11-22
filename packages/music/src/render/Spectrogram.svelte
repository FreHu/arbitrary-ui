<script lang="ts">
	import { heat } from './audio';
	import SoundFrame from './SoundFrame.svelte';
	import {
		accent,
		LOW_HZ,
		prepare2d,
		runFrames,
		type SoundFrameProps
	} from './sound-frame';

	let {
		analyser,
		running = true,
		tall = false,
		full = false
	}: SoundFrameProps = $props();

	/** Sets a log frequency axis up to all the playback rate holds, so an encoder's cutoff shows; guides mark where the ear splits lows, mids and highs. */
	const HI = $derived(analyser.context.sampleRate / 2);
	const GUIDES = [200, 2000];
	/** Sets the scroll speed by the clock, not the frame rate: a 144 Hz screen shows the same picture as a 60 Hz one. */
	const PX_PER_SECOND = 60;

	let canvas = $state<HTMLCanvasElement>();

	function colour(v: number): string {
		const [r, g, b] = heat(v);
		return `rgb(${r},${g},${b})`;
	}

	/** Holds the canvas, bins and the pixel-row → bin map, set up once so stopping keeps the picture. */
	const surface = $derived.by(() => {
		const c = canvas;
		// One pixel to a CSS pixel: it scrolls a pixel at a time, so a denser canvas would scroll slower.
		const g = c && prepare2d(c, 1);
		if (!c || !g) return undefined;
		const bins = new Uint8Array(analyser.frequencyBinCount);
		const rows = Array.from({ length: c.height }, (_, y) => {
			const f = LOW_HZ * Math.pow(HI / LOW_HZ, 1 - y / c.height);
			return Math.min(bins.length - 1, Math.round((f / HI) * bins.length));
		});
		const guides = GUIDES.map((hz) =>
			Math.round(c.height * (1 - Math.log(hz / LOW_HZ) / Math.log(HI / LOW_HZ)))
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
		let owed = 0;
		return runFrames((seconds) => {
			owed += seconds * PX_PER_SECOND;
			const n = Math.floor(owed);
			owed -= n;
			if (n < 1) return;
			analyser.getByteFrequencyData(bins);
			// Scroll left; the newest moment fills the right-hand columns.
			g.drawImage(c, -n, 0);
			const x = c.width - n;
			for (let y = 0; y < c.height; y++) {
				g.fillStyle = colour(bins[rows[y]] / 255);
				g.fillRect(x, y, n, 1);
			}
			g.fillStyle = accent(0.5);
			for (const y of guides) g.fillRect(x, y, n, 1);
		});
	});
</script>

<SoundFrame
	bind:canvas
	class="au-spectrogram"
	{tall}
	{full}
>
	<span class="axis-label hz top">{Math.round(HI / 1000)} kHz</span>
	<span class="axis-label hz bottom">{LOW_HZ} Hz</span>
</SoundFrame>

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
