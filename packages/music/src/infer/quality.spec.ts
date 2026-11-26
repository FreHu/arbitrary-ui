import { describe, expect, it } from 'vitest';
import { QualityMeter, verdict, type QualityAnalysis } from './quality';
import type { SoundFormat } from './sound-format';

/** Makes a seeded random, so a failure repeats. */
function seeded(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) >>> 0;
		return seed / 2 ** 32;
	};
}

/**
 * Builds flat content from 50 Hz up to `top`, as random-phase sines 25 Hz apart, peaking near 0.5;
 * `above` adds the same up to `aboveTo`, this many dB quieter (an earlier copy's noise).
 */
function content(
	rate: number,
	seconds: number,
	top: number,
	above?: { db: number; to: number }
): Float32Array {
	const r = seeded(7);
	const n = Math.round(rate * seconds);
	const out = new Float32Array(n);
	const add = (lo: number, hi: number, gain: number) => {
		for (let f = lo; f < hi; f += 25) {
			// A rotating phasor: a multiply-add a sample, not a Math.sin.
			const w = (2 * Math.PI * f) / rate;
			const cw = Math.cos(w);
			const sw = Math.sin(w);
			const phase = r() * 2 * Math.PI;
			let s = Math.sin(phase);
			let c = Math.cos(phase);
			for (let i = 0; i < n; i++) {
				out[i] += gain * s;
				const next = s * cw + c * sw;
				c = c * cw - s * sw;
				s = next;
			}
		}
	};
	add(50, top, 1);
	if (above) add(top + 12.5, above.to, 10 ** (above.db / 20));
	let peak = 0;
	for (const v of out) peak = Math.max(peak, Math.abs(v));
	for (let i = 0; i < n; i++) out[i] *= 0.5 / peak;
	return out;
}

function analyze(
	samples: Float32Array,
	rate: number,
	bitDepth?: number,
	chunk = samples.length
) {
	const m = new QualityMeter({
		sampleRate: rate,
		channels: 1,
		length: samples.length,
		width: 64,
		height: 32,
		bitDepth
	});
	for (let at = 0; at < samples.length; at += chunk)
		m.feed([samples.subarray(at, Math.min(samples.length, at + chunk))]);
	return m.finish();
}

const FLAC: SoundFormat = { codec: 'FLAC', lossless: true };
const mp3 = (kbps: number): SoundFormat => ({
	codec: 'MP3',
	lossless: false,
	kbps
});
const headline = (format: SoundFormat, a: QualityAnalysis) =>
	verdict(format, a).findings[0];

describe('QualityMeter and verdict', () => {
	// Lossy content cut at 16 kHz, and a second of mono to the top: each made once.
	const cutAt16k = analyze(content(44100, 2, 16000), 44100);
	const mono = content(44100, 1, 21900);

	it('finds no wall in a lossless file whose content runs to the top', () => {
		const a = analyze(content(44100, 2, 21900), 44100);
		expect(a.wall).toBeUndefined();
		expect(a.topHz).toBeGreaterThan(21500);
		expect(verdict(FLAC, a)).toEqual({
			level: 'good',
			findings: [{ kind: 'lossless', hz: a.topHz }]
		});
	});

	it('finds the wall of a lossless file made from a lossy one', () => {
		for (const [top, a] of [
			[16000, cutAt16k],
			[20000, analyze(content(44100, 2, 20000), 44100)]
		] as const) {
			expect(Math.abs(a.wall!.hz - top)).toBeLessThan(150);
			expect(verdict(FLAC, a).level).toBe('bad');
			expect(headline(FLAC, a).kind).toBe('fromLossy');
		}
	});

	it('tells a hi-res file made from a 44.1 kHz one', () => {
		const a = analyze(content(96000, 2, 21900), 96000);
		expect(headline(FLAC, a)).toMatchObject({ kind: 'upsampled', from: 44100 });
	});

	it("takes a lossy file's own lowpass as what it claims", () => {
		expect(
			headline(mp3(320), analyze(content(44100, 2, 20200), 44100)).kind
		).toBe('lossy');
		expect(
			headline(mp3(128), analyze(content(44100, 2, 16600), 44100)).kind
		).toBe('lossy');
	});

	it('tells a lossy file re-encoded from another', () => {
		// Its wall far below what 320 kbps keeps.
		expect(headline(mp3(320), cutAt16k).kind).toBe('reencoded');
		// An earlier copy's wall, with that copy's noise above it, which this encoder kept.
		const passed = analyze(
			content(44100, 2, 20000, { db: -20, to: 21900 }),
			44100
		);
		expect(passed.wall!.above).toBeGreaterThan(-70);
		expect(headline(mp3(320), passed).kind).toBe('reencoded');
	});

	it('reads the same fed in chunks as whole', () => {
		const s = content(44100, 2, 18000);
		const whole = analyze(s, 44100);
		const chunked = analyze(s, 44100, undefined, 10007);
		expect(chunked.image).toEqual(whole.image);
		expect(chunked.spectrum).toEqual(whole.spectrum);
		expect(chunked.wall).toEqual(whole.wall);
	});

	it('tells 24 bits that hold only 16', () => {
		const s = mono;
		// As a browser decodes 24-bit integers: n/8388608 below zero, n/8388607 above.
		const as24 = (q: (v: number) => number) =>
			s.map((v) => {
				const n = q(v);
				return n < 0 ? n / 8388608 : n / 8388607;
			});
		const real = analyze(
			as24((v) => Math.round(v * 8388607)),
			44100,
			24
		);
		const padded = analyze(
			as24((v) => Math.round(v * 32767) * 256),
			44100,
			24
		);
		expect(real.lowBits).toBeGreaterThan(0.9);
		expect(padded.lowBits).toBe(0);
		expect(verdict(FLAC, padded).findings.map((f) => f.kind)).toContain(
			'padded'
		);
	});

	it('counts the places it clips, flat at full scale, not single loud samples or overshoot', () => {
		const s = mono.slice();
		s[1000] = 1;
		s.fill(1, 5000, 5005);
		s.fill(-1, 9000, 9003);
		s.set([1.01, 1.02, 1.015, 1.03], 12000);
		const a = analyze(s, 44100);
		expect(a.clips).toBe(2);
		expect(verdict(FLAC, a).findings.at(-1)).toEqual({
			kind: 'clipped',
			places: 2
		});
	});
});
