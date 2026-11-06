// Sound made from numbers: notes synthesized as samples, encoded as WAV or as waveform peaks.

/** Samples per second: low, so a clip fits in a JSON example. */
export const SOUND_RATE = 11025;

/** A MIDI note's frequency: 69 is A4, 440 Hz. */
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Plucked notes, each `[midi, start s, length s]`: a quick attack, then a decay, with a little overtone. */
export function pluck(notes: [number, number, number][], seconds: number) {
	const out = new Float32Array(Math.round(seconds * SOUND_RATE));
	for (const [midi, start, length] of notes) {
		const f = hz(midi);
		const from = Math.round(start * SOUND_RATE);
		const n = Math.round(length * SOUND_RATE);
		for (let i = 0; i < n && from + i < out.length; i++) {
			const t = i / SOUND_RATE;
			const env = Math.min(1, t / 0.005) * Math.exp(-t * 5);
			out[from + i] +=
				0.45
				* env
				* (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
		}
	}
	return out;
}

/** 8-bit mono WAV, base64: small enough to sit in a JSON example. */
export function wav(samples: Float32Array): string {
	const b = Buffer.alloc(44 + samples.length);
	b.write('RIFF', 0);
	b.writeUInt32LE(36 + samples.length, 4);
	b.write('WAVEfmt ', 8);
	b.writeUInt32LE(16, 16);
	b.writeUInt16LE(1, 20);
	b.writeUInt16LE(1, 22);
	b.writeUInt32LE(SOUND_RATE, 24);
	b.writeUInt32LE(SOUND_RATE, 28);
	b.writeUInt16LE(1, 32);
	b.writeUInt16LE(8, 34);
	b.write('data', 36);
	b.writeUInt32LE(samples.length, 40);
	for (let i = 0; i < samples.length; i++)
		b[44 + i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 127 + 128);
	return b.toString('base64');
}

/**
 * Each pixel's lowest and highest sample, as 8-bit values in one flat list: the `data` of BBC
 * audiowaveform's JSON.
 */
export function peaks(
	samples: Float32Array,
	samplesPerPixel: number
): number[] {
	const data: number[] = [];
	for (let i = 0; i < samples.length; i += samplesPerPixel) {
		let lo = 0;
		let hi = 0;
		for (let j = i; j < Math.min(samples.length, i + samplesPerPixel); j++) {
			lo = Math.min(lo, samples[j]);
			hi = Math.max(hi, samples[j]);
		}
		data.push(Math.round(lo * 127), Math.round(hi * 127));
	}
	return data;
}
