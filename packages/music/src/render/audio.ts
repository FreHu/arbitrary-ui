import type { Peaks } from '../infer/audio';
import { fitCanvas } from '@arbitrary-ui/viewer/render/canvas';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';

/** Sets the columns kept from a decoded clip: enough for a wide waveform, little to store. */
const COLUMNS = 1200;

/** Returns the min/max outline of a decoded clip, mid (mono) signal. */
export function peaksFromBuffer(buf: AudioBuffer): Peaks {
	const l = buf.getChannelData(0);
	const r = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l;
	const columns = Math.min(COLUMNS, l.length);
	const step = l.length / columns;
	const min: number[] = [];
	const max: number[] = [];
	for (let x = 0; x < columns; x++) {
		let lo = 0;
		let hi = 0;
		const end = Math.floor((x + 1) * step);
		for (let i = Math.floor(x * step); i < end; i++) {
			const v = (l[i] + r[i]) / 2;
			if (v < lo) lo = v;
			if (v > hi) hi = v;
		}
		min.push(lo);
		max.push(hi);
	}
	return {
		min,
		max,
		duration: buf.duration
	};
}

/** Decodes without an AudioContext that plays, so nothing asks for autoplay permission. */
/**
 * Returns samples for a waveform: mono at 8 kHz, plenty for a loudness outline a few thousand points
 * wide. A 156 MB, 96 kHz FLAC decodes in 1.5 s into 13 MB of samples this way; at full rate it's
 * hundreds. The bytes are consumed (decodeAudioData detaches them).
 */
export async function decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
	return new OfflineAudioContext(1, 1, 8000).decodeAudioData(bytes);
}

/**
 * Draws a min/max column per pixel, the part before `progress` in the played colour. Colours come
 * from the canvas's CSS: `color` for played, `--rest` for the rest.
 */
export function drawPeaks(
	canvas: HTMLCanvasElement,
	peaks: Peaks,
	progress = 0,
	/** Lists 0…1 places to tick along the bottom edge: where lyric lines start. */
	marks: number[] = []
) {
	const g = canvas.getContext('2d');
	if (!g || !fitCanvas(canvas)) return;
	const dpr = devicePixelRatio || 1;
	const w = canvas.width;
	const h = canvas.height;
	const css = getComputedStyle(canvas);
	const played = css.color;
	const rest = css.getPropertyValue('--rest').trim() || played;
	g.clearRect(0, 0, w, h);
	const n = peaks.min.length;
	const mid = h / 2;
	const bar = Math.max(1, Math.round(dpr));
	for (let x = 0; x < w; x += bar) {
		// Each pixel takes its share of columns: the widest swing among them.
		const from = Math.floor((x / w) * n);
		const to = Math.max(from + 1, Math.floor(((x + bar) / w) * n));
		let lo = 0;
		let hi = 0;
		for (let i = from; i < to && i < n; i++) {
			if (peaks.min[i] < lo) lo = peaks.min[i];
			if (peaks.max[i] > hi) hi = peaks.max[i];
		}
		g.fillStyle = x / w < progress ? played : rest;
		g.fillRect(x, mid - hi * mid, bar, Math.max(bar, (hi - lo) * mid));
	}
	const tick = Math.round(4 * dpr);
	g.fillStyle = played;
	for (const m of marks)
		g.fillRect(Math.round(m * w), h - tick, Math.max(1, Math.round(dpr)), tick);
}

/** Formats m:ss, or tenths of a second for a short clip (UI sounds are under one). */
export function clock(seconds: number, short = seconds < 10): string {
	if (!Number.isFinite(seconds)) return '–:––';
	if (short) return `${Math.max(0, seconds).toFixed(1)} s`;
	const s = Math.max(0, Math.floor(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

let shared: AudioContext | undefined;
/** Returns one context for everything that plays, created on the first click. */
export function audioContext(): AudioContext {
	shared ??= new AudioContext();
	if (shared.state === 'suspended') inBackground(shared.resume());
	return shared;
}

/** Returns a spectrogram's colour for a level 0–1: magma-like on near-black, quiet dark, loud red, orange, pale yellow. */
export function heat(v: number): [number, number, number] {
	if (v < 0.02) return [16, 15, 12];
	return [
		Math.min(255, v * 320),
		Math.min(255, Math.max(0, v - 0.42) * 460),
		Math.min(255, v < 0.45 ? v * 300 : Math.max(0, (0.95 - v) * 340))
	];
}

/** Makes the analyser a spectrogram reads: fine frequency bins, lightly smoothed. */
export const spectrumTap = (ctx: AudioContext) =>
	new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0.55 });

/** Describes a sound that is playing, by the way to stop it. */
export type Playback = { stop: () => void };

let playing: Playback | undefined;
/** Starting one sound stops the one before. */
export function claimPlayback(p: Playback) {
	if (playing && playing !== p) playing.stop();
	playing = p;
}
export function releasePlayback(p: Playback) {
	if (playing === p) playing = undefined;
}
