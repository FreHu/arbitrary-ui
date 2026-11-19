// Checks whether a sound file is the quality it claims: where its content stops (a lossy encoder cuts
// everything above a frequency, the "wall"), whether that wall came from this file's own codec or
// from an earlier lossy copy, whether a hi-res file was upsampled, whether 24 bits carry more than
// 16, and whether it clips. Fed decoded samples in chunks (a long recording never sits in memory
// whole); also draws the whole track as a spectrogram, linear in frequency up to the file's own
// Nyquist frequency, where encoders' walls stand apart.
import { fft } from './fft';
import type { SoundFormat } from './sound-format';

export const FFT_SIZE = 4096;
/** Sets the transforms per column of the picture: the mean of several, so a column stands for its stretch. */
const PER_COLUMN = 4;
/** Sets the picture's levels: 0 dBFS bright, this far below dark. */
export const FLOOR_DB = -120;

export interface QualitySetup {
	sampleRate: number;
	channels: number;
	/** Holds the samples per channel, as far as known before decoding: frames are spread over this many. */
	length: number;
	/** Holds the picture's size. */
	width: number;
	height: number;
	/** Holds the file's bits per sample: past 16, whether the low bits carry anything is checked. */
	bitDepth?: number;
}

export interface Wall {
	/** Holds where the content stops. */
	hz: number;
	/** Holds the spectrum just below the wall, and above it, in dB under the 1–4 kHz level. */
	below: number;
	above: number;
}

export interface QualityAnalysis {
	sampleRate: number;
	seconds: number;
	/** Holds the mean spectrum over the track, dB per FFT bin. */
	spectrum: Float32Array;
	wall?: Wall;
	/** Holds the highest frequency within 60 dB of the 1–4 kHz level. */
	topHz: number;
	peakDb: number;
	/** Counts the places where the samples sit at full scale for 3 or more in a row. */
	clips: number;
	/** Holds the share of a 24-bit file's samples whose low 8 bits aren't zero. */
	lowBits?: number;
	/** Holds the picture: `width × height` levels 0–255, row 0 the highest frequency. */
	image: Uint8Array;
	width: number;
	height: number;
}

const hann = Float64Array.from(
	{ length: FFT_SIZE },
	(_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_SIZE)
);
/** Holds a full-scale sine's power in its bin, so levels read in dBFS. */
const FULL_SCALE = (hann.reduce((a, b) => a + b, 0) / 2) ** 2;

/** Takes the decoded samples in order, chunk by chunk; `finish` says what they show. */
export class QualityMeter {
	#s: QualitySetup;
	#frames: number;
	/** Holds where each frame starts, in samples. */
	#starts: Float64Array;
	#next = 0;
	/** Holds the mono mix not yet past: the tail a frame starting in one chunk needs from the next. */
	#mono = new Float32Array(0);
	#monoAt = 0;
	#sum: Float64Array;
	#counted = 0;
	#cells: Float64Array;
	#cellFrames: Uint16Array;
	#rowOf: Uint16Array;
	#seen = 0;
	#peak = 0;
	#clips = 0;
	#runs: number[];
	#last: number[];
	#low = 0;
	#lowSet = 0;
	#re = new Float64Array(FFT_SIZE);
	#im = new Float64Array(FFT_SIZE);

	constructor(setup: QualitySetup) {
		this.#s = setup;
		const { width, height, length } = setup;
		this.#frames = width * PER_COLUMN;
		const span = Math.max(0, length - FFT_SIZE);
		this.#starts = Float64Array.from({ length: this.#frames }, (_, i) =>
			Math.floor((span * (i + 0.5)) / this.#frames)
		);
		this.#sum = new Float64Array(FFT_SIZE / 2);
		this.#cells = new Float64Array(width * height);
		this.#cellFrames = new Uint16Array(width);
		const bins = FFT_SIZE / 2;
		this.#rowOf = Uint16Array.from({ length: bins }, (_, k) =>
			Math.min(height - 1, Math.floor(height * (1 - (k + 0.5) / bins)))
		);
		this.#runs = new Array(setup.channels).fill(0);
		this.#last = new Array(setup.channels).fill(NaN);
	}

	feed(channels: Float32Array[]) {
		const n = channels[0]?.length ?? 0;
		this.#checkSamples(channels, n);
		// The mono mix, after what is left of the last chunk.
		const mono = new Float32Array(this.#mono.length + n);
		mono.set(this.#mono);
		for (const ch of channels)
			for (let i = 0; i < n; i++)
				mono[this.#mono.length + i] += ch[i] / channels.length;
		this.#seen += n;
		const end = this.#monoAt + mono.length;
		while (
			this.#next < this.#frames
			&& this.#starts[this.#next] + FFT_SIZE <= end
		) {
			const at = this.#starts[this.#next] - this.#monoAt;
			if (at >= 0) this.#frame(mono.subarray(at, at + FFT_SIZE), this.#next);
			this.#next++;
		}
		const keep = Math.min(mono.length, FFT_SIZE);
		this.#mono = mono.slice(mono.length - keep);
		this.#monoAt = end - keep;
	}

	#checkSamples(channels: Float32Array[], n: number) {
		const deep = (this.#s.bitDepth ?? 0) > 16;
		channels.forEach((ch, c) => {
			let run = this.#runs[c];
			let last = this.#last[c];
			for (let i = 0; i < n; i++) {
				const v = ch[i];
				const a = Math.abs(v);
				if (a > this.#peak) this.#peak = a;
				// Clipped is flat at full scale; a lossy decoder's overshoot past 1 isn't flat.
				if (a >= 0.999 && v === last) {
					if (++run === 2) this.#clips++;
				} else run = 0;
				last = v;
				// A browser decodes 24-bit samples as n/8388608 below zero and n/8388607 above; under
				// 0.25 a float holds them exactly, so the low 8 bits can be read back.
				if (deep && a > 1e-4 && a < 0.25) {
					this.#low++;
					if (Math.round(v < 0 ? v * 8388608 : v * 8388607) % 256 !== 0)
						this.#lowSet++;
				}
			}
			this.#runs[c] = run;
			this.#last[c] = last;
		});
	}

	#frame(samples: Float32Array, index: number) {
		const re = this.#re;
		const im = this.#im;
		let energy = 0;
		for (let i = 0; i < FFT_SIZE; i++) {
			const v = samples[i];
			energy += v * v;
			re[i] = v * hann[i];
			im[i] = 0;
		}
		fft(re, im);
		const { width, height } = this.#s;
		const col = Math.min(width - 1, Math.floor(index / PER_COLUMN));
		const cells = this.#cells;
		const base = col * height;
		const silent = energy / FFT_SIZE < 1e-10;
		for (let k = 0; k < FFT_SIZE / 2; k++) {
			const p = (re[k] * re[k] + im[k] * im[k]) / FULL_SCALE;
			cells[base + this.#rowOf[k]] += p;
			if (!silent) this.#sum[k] += p;
		}
		this.#cellFrames[col]++;
		// Silence says nothing about where content stops.
		if (!silent) this.#counted++;
	}

	finish(): QualityAnalysis {
		const { width, height, sampleRate } = this.#s;
		const bins = FFT_SIZE / 2;
		const perRow = bins / height;
		const image = new Uint8Array(width * height);
		for (let col = 0; col < width; col++) {
			const frames = this.#cellFrames[col];
			if (!frames) continue;
			for (let row = 0; row < height; row++) {
				const p = this.#cells[col * height + row] / frames / perRow;
				const db = 10 * Math.log10(p + 1e-20);
				image[col * height + row] = Math.max(
					0,
					Math.min(255, Math.round((255 * (db - FLOOR_DB)) / -FLOOR_DB))
				);
			}
		}
		const spectrum = Float32Array.from(
			this.#sum,
			(p) => 10 * Math.log10(p / Math.max(1, this.#counted) + 1e-20)
		);
		return {
			sampleRate,
			seconds: this.#seen / sampleRate,
			spectrum,
			...edges(spectrum, sampleRate),
			peakDb: 20 * Math.log10(this.#peak || 1e-10),
			clips: this.#clips,
			lowBits: this.#low ? this.#lowSet / this.#low : undefined,
			image,
			width,
			height
		};
	}
}

/** Finds where the content stops: a wall (a sharp drop), and the highest frequency still well heard. */
export function edges(
	spectrum: Float32Array,
	sampleRate: number
): { wall?: Wall; topHz: number } {
	const binHz = sampleRate / FFT_SIZE;
	const bin = (hz: number) =>
		Math.max(0, Math.min(spectrum.length - 1, Math.round(hz / binHz)));
	const mean = (lo: number, hi: number) => {
		const a = bin(lo);
		const b = Math.max(a + 1, bin(hi));
		let s = 0;
		for (let k = a; k < b; k++) s += spectrum[k];
		return s / (b - a);
	};
	const ref = mean(1000, 4000);
	const nyquist = sampleRate / 2;
	// A drop of 18 dB between the 400 Hz either side of a frequency, 100 Hz apart: an encoder's
	// lowpass. A master's gentle rolloff (and the anti-alias filter at the very top) drops less.
	let best = { hz: 0, drop: 0 };
	for (let hz = 8000; hz < nyquist - 600; hz += binHz) {
		const drop = mean(hz - 500, hz - 100) - mean(hz + 100, hz + 500);
		if (drop > best.drop) best = { hz, drop };
	}
	let wall: Wall | undefined;
	if (best.drop >= 18) {
		const below = mean(best.hz - 1500, best.hz - 200);
		// Where the drop starts, not its middle: a resampler's slope is a kilohertz wide.
		let hz = best.hz - 1000;
		while (hz < best.hz && mean(hz - 50, hz + 50) > below - 6) hz += binHz;
		wall = {
			hz,
			below: below - ref,
			above: mean(best.hz + 200, Math.min(nyquist - 100, best.hz + 3000)) - ref
		};
	}
	let topHz = 0;
	const w = Math.max(1, bin(200));
	for (let k = bin(2000); k < spectrum.length - w; k++) {
		let m = 0;
		for (let j = 0; j < w; j++) m += spectrum[k + j];
		if (m / w > ref - 60) topHz = (k + w / 2) * binHz;
	}
	return { wall, topHz };
}

export type Finding =
	| { kind: 'lossless'; hz: number }
	| { kind: 'fromLossy'; hz: number }
	| { kind: 'maybeFromLossy'; hz: number }
	| { kind: 'upsampled'; from: number; hz: number }
	| { kind: 'lossy'; hz: number }
	| { kind: 'reencoded'; hz: number }
	| { kind: 'padded' }
	| { kind: 'clipped'; places: number };

export interface Verdict {
	/** Says how it compares with what it claims: as claimed, doubtful, or not. */
	level: 'good' | 'doubtful' | 'bad';
	/** Lists the headline first, then notes. */
	findings: Finding[];
}

/**
 * Returns the lowest cutoff a lossy encoder keeps at a bitrate, from a full-band source: LAME's lowpass
 * table (128 kbps ≈ 17 kHz … 320 ≈ 20.5 kHz), AAC and Vorbis about the same, Opus 20 kHz from
 * 64 kbps up. A wall well below it came from an earlier copy.
 */
function keeps(format: SoundFormat): number | undefined {
	const k = format.kbps;
	if (format.codec === 'Opus')
		return k === undefined || k >= 64 ? 19500 : undefined;
	if (k === undefined) return undefined;
	if (k >= 256) return 19000;
	if (k >= 192) return 18000;
	if (k >= 160) return 16800;
	if (k >= 128) return 15500;
	return undefined;
}

export function verdict(format: SoundFormat, a: QualityAnalysis): Verdict {
	const findings: Finding[] = [];
	const nyquist = a.sampleRate / 2;
	const wall = a.wall;
	let level: Verdict['level'] = 'good';
	if (format.lossless) {
		const edge = wall?.hz ?? a.topHz;
		// A hi-res file whose content stops where a 44.1 or 48 kHz one's must.
		if (nyquist > 24500 && edge < 24500 && edge > 19000) {
			findings.push({
				kind: 'upsampled',
				from: edge < 22600 ? 44100 : 48000,
				hz: edge
			});
			level = 'doubtful';
		} else if (wall && wall.hz < 20800) {
			findings.push({ kind: 'fromLossy', hz: wall.hz });
			level = 'bad';
		} else if (wall && wall.hz < 21500) {
			findings.push({ kind: 'maybeFromLossy', hz: wall.hz });
			level = 'doubtful';
		} else findings.push({ kind: 'lossless', hz: edge });
		if (a.lowBits !== undefined && a.lowBits < 0.01) {
			findings.push({ kind: 'padded' });
			if (level === 'good') level = 'doubtful';
		}
	} else {
		const edge = wall?.hz ?? a.topHz;
		const least = keeps(format);
		// The encoder's own lowpass leaves 75 dB and more under the music above it; an earlier
		// copy's wall, passed through, keeps that copy's noise there, about 60 dB under.
		const passedThrough = wall !== undefined && wall.above > -70;
		if (passedThrough || (least !== undefined && edge < least - 300)) {
			findings.push({ kind: 'reencoded', hz: edge });
			level = 'bad';
		} else findings.push({ kind: 'lossy', hz: edge });
	}
	// The master's doing, the same in every copy: a note, not a mark against this one.
	if (a.clips > 0) findings.push({ kind: 'clipped', places: a.clips });
	return { level, findings };
}
