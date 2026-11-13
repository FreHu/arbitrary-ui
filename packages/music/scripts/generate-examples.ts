/**
 * Writes music's examples to packages/music/src/examples/06-audio/. Deterministic: re-running
 * produces identical files. `npm run examples` runs it after the app's own.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { random, round } from '../../../scripts/lib/random-data.ts';
import { peaks, pluck, SOUND_RATE, wav } from './sound.ts';

const OUT = join(import.meta.dirname, '..', 'src', 'examples');

const ARPEGGIO: [number, number, number][] = [
	60, 64, 67, 72, 76, 72, 67, 64, 62, 65, 69, 74, 77, 74, 69, 65
].map((m, i) => [m, i * 0.16, 0.9]);

/** A TTS-style response, a chime as a data URI, and a table of short clips. */
function audioExample() {
	const clip = (notes: [number, number, number][], s: number) =>
		`data:audio/wav;base64,${wav(pluck(notes, s))}`;
	return {
		speech: {
			audioContent: wav(pluck(ARPEGGIO, 3.4)),
			audioConfig: {
				audioEncoding: 'LINEAR16',
				sampleRateHertz: SOUND_RATE
			}
		},
		chime: clip(
			[
				[84, 0, 1.2],
				[79, 0.25, 1.2]
			],
			1.5
		),
		sounds: [
			{
				name: 'Notification',
				durationMs: 600,
				file: clip([[88, 0, 0.6]], 0.6)
			},
			{
				name: 'Success',
				durationMs: 700,
				file: clip(
					[
						[72, 0, 0.6],
						[79, 0.12, 0.6]
					],
					0.75
				)
			},
			{
				name: 'Error',
				durationMs: 700,
				file: clip(
					[
						[52, 0, 0.6],
						[48, 0.15, 0.6]
					],
					0.75
				)
			}
		]
	};
}

/** BBC audiowaveform JSON (version 2) of the arpeggio. */
function waveformPeaks() {
	const spp = 64;
	const data = peaks(pluck(ARPEGGIO, 3.4), spp);
	return {
		version: 2,
		channels: 1,
		sample_rate: SOUND_RATE,
		samples_per_pixel: spp,
		bits: 8,
		length: data.length / 2,
		data
	};
}

/** Tone.js MIDI JSON: melody, bass and chords over C–G–Am–F, twice. */
function midiSong() {
	const r = random(31);
	const beat = 60 / 110;
	const chords = [
		[60, 64, 67],
		[59, 62, 67],
		[57, 60, 64],
		[57, 60, 65]
	];
	const note = (
		midi: number,
		time: number,
		duration: number,
		velocity: number
	) => ({
		midi,
		time: round(time, 3),
		duration: round(duration, 3),
		velocity
	});
	const melody = [];
	const bass = [];
	const pads = [];
	for (let bar = 0; bar < 8; bar++) {
		const chord = chords[bar % 4];
		const t = bar * 4 * beat;
		bass.push(
			note(chord[0] - 24, t, 2 * beat, 0.9),
			note(chord[0] - 24, t + 2 * beat, 2 * beat, 0.7)
		);
		for (const m of chord) pads.push(note(m, t, 4 * beat, 0.35));
		for (let step = 0; step < 8; step++) {
			if (r.chance(0.25)) continue;
			const m = chord[r.int(0, 2)] + 12 + (r.chance(0.2) ? 2 : 0);
			melody.push(
				note(m, t + (step * beat) / 2, beat / 2, r.between(0.6, 0.9))
			);
		}
	}
	return {
		header: {
			name: 'Four chords',
			ppq: 480,
			tempos: [{ bpm: 110, ticks: 0 }]
		},
		tracks: [
			{
				name: 'Melody',
				channel: 0,
				instrument: { name: 'electric piano' },
				notes: melody
			},
			{
				name: 'Bass',
				channel: 1,
				instrument: { name: 'synth bass' },
				notes: bass
			},
			{
				name: 'Chords',
				channel: 2,
				instrument: { name: 'pad' },
				notes: pads
			}
		]
	};
}

const examples: { file: string; data: unknown }[] = [
	// Base64 WAV as a TTS response's audioContent, a data URI, and a table of clips: play, seek, spectrogram.
	{ file: '06-audio/30-audio', data: audioExample() },
	// BBC audiowaveform JSON: drawn, not listed.
	{ file: '06-audio/31-waveform-peaks', data: waveformPeaks() },
	// Tone.js MIDI JSON: a piano roll that plays on a small synth.
	{ file: '06-audio/32-midi-song', data: midiSong() }
];

for (const e of examples) {
	const path = join(OUT, `${e.file}.json`);
	mkdirSync(join(path, '..'), { recursive: true });
	const options = await resolveConfig(path);
	writeFileSync(
		path,
		await format(JSON.stringify(e.data), { ...options, filepath: path })
	);
	console.log(`wrote music: ${e.file}`);
}
