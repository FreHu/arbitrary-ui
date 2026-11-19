// Makes sound from numbers: notes synthesized as samples, encoded as WAV or as waveform peaks.

/** Holds the samples per second: low, so a clip fits in a JSON example. */
export const SOUND_RATE = 11025;

/** Returns a MIDI note's frequency: 69 is A4, 440 Hz. */
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Synthesizes plucked notes, each `[midi, start s, length s]`: a quick attack, then a decay, with a little overtone. */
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

/** Encodes samples as an 8-bit mono WAV in base64, small enough to sit in a JSON example. */
export const wav = (samples: Float32Array): string =>
	wavFile(samples).toString('base64');

/** Holds a WAV's LIST/INFO tags, as players write them: `INAM` title, `IART` artist, `IPRD` album. */
export type WavTags = Partial<Record<'INAM' | 'IART' | 'IPRD', string>>;

/** Encodes samples as an 8-bit mono WAV, with its tags in a LIST/INFO chunk before the sound. */
export function wavFile(samples: Float32Array, tags: WavTags = {}): Buffer {
	const fmt = Buffer.alloc(24);
	fmt.write('fmt ', 0);
	fmt.writeUInt32LE(16, 4);
	fmt.writeUInt16LE(1, 8);
	fmt.writeUInt16LE(1, 10);
	fmt.writeUInt32LE(SOUND_RATE, 12);
	fmt.writeUInt32LE(SOUND_RATE, 16);
	fmt.writeUInt16LE(1, 20);
	fmt.writeUInt16LE(8, 22);
	// Last, so an odd length needs no pad byte.
	const data = Buffer.alloc(8 + samples.length);
	data.write('data', 0);
	data.writeUInt32LE(samples.length, 4);
	for (let i = 0; i < samples.length; i++)
		data[8 + i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 127 + 128);
	const chunks = [fmt, infoChunk(tags), data].filter((c) => c.length);
	const header = Buffer.alloc(12);
	header.write('RIFF', 0);
	header.writeUInt32LE(4 + chunks.reduce((n, c) => n + c.length, 0), 4);
	header.write('WAVE', 8);
	return Buffer.concat([header, ...chunks]);
}

function infoChunk(tags: WavTags): Buffer {
	const fields = Object.entries(tags).map(([id, text]) => {
		const value = Buffer.from(`${text}\0`, 'utf8');
		const head = Buffer.alloc(8);
		head.write(id, 0);
		head.writeUInt32LE(value.length, 4);
		return Buffer.concat([head, value, Buffer.alloc(value.length & 1)]);
	});
	if (!fields.length) return Buffer.alloc(0);
	const body = Buffer.concat([Buffer.from('INFO'), ...fields]);
	const head = Buffer.alloc(8);
	head.write('LIST', 0);
	head.writeUInt32LE(body.length, 4);
	return Buffer.concat([head, body]);
}

/**
 * Finds each pixel's lowest and highest sample, as 8-bit values in one flat list: the `data` of BBC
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
