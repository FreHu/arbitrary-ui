<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { onDestroy, untrack } from 'svelte';
	import type { Note, Notes } from '../infer/audio';
	import { spokenLength } from '@arbitrary-ui/core/i18n/language.svelte';
	import { t } from '../i18n/index';
	import {
		audioContext,
		claimPlayback,
		clock,
		releasePlayback,
		spectrumTap
	} from './audio';
	import { fitCanvas, watchSize } from '@arbitrary-ui/viewer/render/canvas';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconPlay from '~icons/lucide/play';
	import IconSquare from '~icons/lucide/square';
	import '@arbitrary-ui/viewer/render/palette.css';
	import { countFormatter } from '@arbitrary-ui/viewer/render/context';
	import ClockTime from './ClockTime.svelte';
	import PlayButton from './PlayButton.svelte';
	import Spectrogram from './Spectrogram.svelte';

	let {
		notes,
		collapsed = false
	}: {
		notes: Notes;
		/** Starts as its title line only: nested in a table, many rolls would bury the rows. */
		collapsed?: boolean;
	} = $props();
	const count = countFormatter();
	let open = $state(untrack(() => !collapsed));

	/** Scheduling thousands of oscillators at once stalls the page; a sketch of the song is enough. */
	const MAX_VOICES = 4000;
	const NAMES = [
		'C',
		'C♯',
		'D',
		'D♯',
		'E',
		'F',
		'F♯',
		'G',
		'G♯',
		'A',
		'A♯',
		'B'
	];
	const nameOf = (m: number) =>
		`${NAMES[Math.round(m) % 12]}${Math.floor(Math.round(m) / 12) - 1}`;

	// Loops, not Math.max(...): spreading a long song overflows the stack.
	const span = $derived.by(() => {
		let end = 0.001;
		let lo = Infinity;
		let hi = -Infinity;
		for (const n of notes.notes) {
			end = Math.max(end, n.time + n.duration);
			lo = Math.min(lo, n.midi);
			hi = Math.max(hi, n.midi);
		}
		// Two semitones of air above and below.
		return {
			end,
			lo: lo - 2,
			hi: hi + 2
		};
	});
	const end = $derived(span.end);
	const lo = $derived(span.lo);
	const hi = $derived(span.hi);
	const height = $derived(Math.min(320, Math.max(120, (hi - lo) * 6)));
	const trackIndex = $derived(new Map(notes.tracks.map((t, i) => [t, i])));
	const named = $derived(notes.tracks.some(Boolean));

	let canvas = $state<HTMLCanvasElement>();
	let box = $state<HTMLElement>();
	let figure = $state<HTMLElement>();
	let redraw = $state(0);
	/** Seconds into the song while it plays. */
	let at = $state<number>();
	let hover = $state<Note>();

	const colour = (track: string) => {
		const i = trackIndex.get(track) ?? 0;
		return `var(--cat-${(i % 8) + 1})`;
	};
	const y = (m: number, h: number) => h - ((m - lo) / (hi - lo)) * h;

	/** The roll's width in CSS pixels, for spacing the time axis. */
	let width = $state(0);
	$effect(() => {
		const b = box;
		if (b)
			return watchSize(b, () => {
				width = b.clientWidth;
				redraw++;
			});
	});

	/** Round steps for the time axis, in seconds. */
	const STEPS = [
		0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600
	];
	/** Times under the roll, at least 64 px apart: the first round step that leaves room. */
	const ticks = $derived.by(() => {
		if (!width) return [];
		const step = STEPS.find((s) => (s / end) * width >= 64) ?? end;
		const out: number[] = [];
		// None so near the end that its label would run off the roll.
		for (let s = 0; s <= end - step * 0.4; s += step)
			out.push(Math.round(s * 10) / 10);
		return out;
	});
	/** "2.5 s" under a minute, else "1:30". */
	const tickLabel = (s: number) =>
		end < 60 ? `${Number(s.toFixed(1))} s` : clock(s, false);

	$effect(() => {
		void redraw;
		const c = canvas;
		const g = c?.getContext('2d');
		if (!c || !g || !figure || !fitCanvas(c)) return;
		const dpr = devicePixelRatio || 1;
		const w = c.width;
		const h = c.height;
		const css = getComputedStyle(figure);
		const colours: Record<string, string> = {};
		const resolve = (v: string) =>
			(colours[v] ??= css.getPropertyValue(v.slice(4, -1)).trim() || '#888');
		g.clearRect(0, 0, w, h);
		// Octave lines at each C, so a pitch can be read off the left edge.
		g.fillStyle = css.getPropertyValue('--grid').trim();
		for (let m = Math.ceil(lo / 12) * 12; m <= hi; m += 12)
			g.fillRect(0, Math.round(y(m, h)), w, Math.max(1, dpr));
		// And a line at each time on the axis, so a note's start can be read off below.
		for (const s of ticks)
			if (s > 0) g.fillRect(Math.round((s / end) * w), 0, Math.max(1, dpr), h);
		const now = at;
		const row = Math.max(2, (h / (hi - lo)) * 0.8);
		for (const n of notes.notes) {
			const sounding =
				now !== undefined && n.time <= now && now < n.time + n.duration;
			// Stopped: all notes alike; playing: the sounding ones stand out.
			g.globalAlpha = 0.85;
			if (now !== undefined) g.globalAlpha = sounding ? 1 : 0.45;
			g.fillStyle = resolve(colour(n.track));
			const x = (n.time / end) * w;
			const nw = Math.max(dpr * 2, (n.duration / end) * w - dpr);
			const nh = sounding ? row * 1.6 : row;
			g.fillRect(x, y(n.midi, h) - nh / 2, nw, nh);
		}
		g.globalAlpha = 1;
		if (now !== undefined) {
			g.fillStyle = css.color;
			g.fillRect((now / end) * w, 0, Math.max(1, dpr), h);
		}
	});

	let voices: OscillatorNode[] = [];
	let frame = 0;
	const playback = { stop };

	function stop() {
		for (const o of voices) o.stop();
		voices = [];
		cancelAnimationFrame(frame);
		at = undefined;
		releasePlayback(playback);
	}

	/** Taps the synth's output; made on the first play, kept for the next. */
	let analyser = $state.raw<AnalyserNode>();
	let spectrum = $state(false);
	function listener(ctx: AudioContext): AudioNode {
		if (!analyser) {
			analyser = spectrumTap(ctx);
			analyser.connect(ctx.destination);
		}
		return analyser;
	}

	/** A plain triangle-wave synth: enough to hear the shape of the notes. */
	function play() {
		if (at !== undefined) return stop();
		claimPlayback(playback);
		const ctx = audioContext();
		const out = new GainNode(ctx, { gain: 0.18 });
		// Through the analyser, so the spectrogram can show what the synth plays.
		out.connect(listener(ctx));
		const start = ctx.currentTime + 0.1;
		for (const n of notes.notes.slice(0, MAX_VOICES)) {
			const t = start + n.time;
			const o = new OscillatorNode(ctx, {
				type: 'triangle',
				frequency: 440 * 2 ** ((n.midi - 69) / 12)
			});
			const env = new GainNode(ctx, { gain: 0 });
			const peak = 0.6 * (n.velocity ?? 0.8);
			const release = Math.min(0.08, n.duration / 2);
			env.gain.setValueAtTime(0, t);
			env.gain.linearRampToValueAtTime(peak, t + 0.01);
			env.gain.setValueAtTime(peak, t + n.duration - release);
			env.gain.linearRampToValueAtTime(0, t + n.duration);
			o.connect(env).connect(out);
			o.start(t);
			o.stop(t + n.duration + 0.02);
			voices.push(o);
		}
		const tick = () => {
			const s = ctx.currentTime - start;
			if (s > end) return stop();
			at = Math.max(0, s);
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
	}

	function move(e: PointerEvent) {
		if (!canvas) return;
		const r = canvas.getBoundingClientRect();
		if (!r.width || !r.height) return;
		const t = ((e.clientX - r.left) / r.width) * end;
		const m = lo + (1 - (e.clientY - r.top) / r.height) * (hi - lo);
		hover = notes.notes.find(
			(n) =>
				n.time <= t && t <= n.time + n.duration && Math.abs(n.midi - m) < 0.75
		);
	}

	onDestroy(stop);
</script>

<!-- Full width: time runs across, so a long piece needs every pixel it can get. -->
<figure
	class="au-piano-roll roll"
	bind:this={figure}
>
	<figcaption class="caption">
		<PlayButton
			icon={at === undefined ? IconPlay : IconSquare}
			label={at === undefined ? t('music.playNotes') : t('music.stop')}
			title={t('music.playNotesTitle')}
			onclick={play}
		/>
		<button
			class="toggle"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<IconChevronRight
				class="chevron {open ? 'open' : ''}"
				aria-hidden="true"
			/>
			{#snippet caption(length: string)}{t('music.pianoRoll', {
					count: notes.notes.length,
					n: count(notes.notes.length),
					length
				})}{/snippet}
			<span aria-hidden="true">{@render caption(clock(end))}</span>
			<span class="sr-only">
				{@render caption(spokenLength(end, end < 10))}
			</span>
		</button>
		{#if named && notes.tracks.length > 1}
			<ul class="legend">
				{#each notes.tracks as t (t)}
					<li class="legend-item">
						<span
							class="swatch"
							style:background={colour(t)}
						></span>
						<span class="track">{t}</span>
					</li>
				{/each}
			</ul>
		{/if}
		{#if open}
			<button
				class={['tool-button compact spectrum', spectrum && 'on']}
				aria-pressed={spectrum}
				use:tooltip={t('music.synthSpectrumTitle')}
				onclick={() => {
					spectrum = !spectrum;
					if (spectrum) listener(audioContext());
				}}
			>
				{t('music.spectrogram')}
			</button>
		{/if}
	</figcaption>
	{#if open}
		<!-- The box has the size; the canvas fills it without a say in the layout (see watchSize). -->
		<div
			class="box"
			style:height="{height}px"
			bind:this={box}
		>
			<canvas
				bind:this={canvas}
				aria-hidden="true"
				onpointermove={move}
				onpointerleave={() => (hover = undefined)}
			></canvas>
			{#if lo + 2 !== hi - 2}
				<!-- Only with more than one pitch: one pitch isn't named top and bottom. -->
				<span class="axis-label pitch lowest">
					{nameOf(lo + 2)}
				</span>
			{/if}
			<span class="axis-label pitch highest">
				{nameOf(hi - 2)}
			</span>
		</div>
		<!-- Seconds under the roll; the caption says the length to a screen reader. -->
		<div
			class="au-time-axis axis-label times"
			aria-hidden="true"
		>
			{#each ticks as s (s)}
				<span
					class={['tick', s > 0 && 'centred']}
					style:left="{(s / end) * 100}%"
				>
					{tickLabel(s)}
				</span>
			{/each}
		</div>
		<div class="readout">
			{#if hover}
				{t('music.noteAt', {
					note: nameOf(hover.midi),
					time: hover.time.toFixed(2),
					duration: hover.duration.toFixed(2)
				})}{hover.track ? ` · ${hover.track}` : ''}
			{:else if at !== undefined}
				<ClockTime
					seconds={at}
					of={end}
				/>
			{/if}
		</div>
		{#if spectrum && analyser}
			<!-- Scrolls while the notes play, holds its picture when stopped. -->
			<Spectrogram
				{analyser}
				running={at !== undefined}
			/>
		{/if}
	{/if}
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.roll {
			--grid: var(--color-neutral-200);
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			width: 100%;
			min-width: 0;
			color: var(--color-ink);
		}
		:global([data-theme='dark']) .roll {
			--grid: var(--color-neutral-800);
		}
		.caption {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.25rem 0.75rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.toggle {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
			font-weight: 500;
			color: var(--color-muted);
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink-soft);
				}
			}
		}
		.toggle :global(.chevron) {
			width: 0.875rem;
			height: 0.875rem;
		}
		.track {
			color: var(--color-ink-soft);
		}
		.spectrum {
			margin-left: auto;
		}
		.box {
			position: relative;
			width: 100%;
			border-radius: var(--radius-md);
			background-color: var(--color-subtle);
		}
		canvas {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
		}
		.pitch {
			pointer-events: none;
			position: absolute;
			left: 0.375rem;
			&.lowest {
				bottom: 0.25rem;
			}
			&.highest {
				top: 0.25rem;
			}
		}
		.times {
			position: relative;
			height: 0.875rem;
			margin-top: -0.25rem;
		}
		.tick {
			position: absolute;
			top: 0;
			white-space: nowrap;
			&.centred {
				translate: -50% 0;
			}
		}
		.readout {
			height: 1rem;
		}
	}
</style>
