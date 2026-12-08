/**
 * Writes music's examples to packages/music/src/examples/images-and-sound/. Deterministic: re-running
 * produces identical files. `npm run examples` runs it after the app's own.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { random, round } from '../../../scripts/lib/random-data.ts';
import { peaks, pluck, SOUND_RATE, wav, wavFile } from './sound.ts';

const OUT = join(import.meta.dirname, '..', 'src', 'examples');

const ARPEGGIO: [number, number, number][] = [
	60, 64, 67, 72, 76, 72, 67, 64, 62, 65, 69, 74, 77, 74, 69, 65
].map((m, i) => [m, i * 0.16, 0.9]);

/** Builds a TTS-style response, a chime as a data URI, and a table of short clips. */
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

/** Builds BBC audiowaveform JSON (version 2) of the arpeggio. */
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

/** Builds Tone.js MIDI JSON: melody, bass and chords over C–G–Am–F, twice. */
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
	// Holds a base64 WAV as a TTS response's audioContent, a data URI, and a table of clips: play, seek, spectrogram.
	{ file: 'images-and-sound/sound-inside-json', data: audioExample() },
	// Draws BBC audiowaveform JSON rather than listing it.
	{ file: 'images-and-sound/waveform-peaks', data: waveformPeaks() },
	// Shows Tone.js MIDI JSON as a piano roll that plays on a small synth.
	{ file: 'images-and-sound/midi-song', data: midiSong() }
];

/**
 * Builds the soundtrack of claude-md-with-a-soundtrack.md, beside it in claude-md/: a plucked
 * I–V–vi–IV loop with a bass under it, tagged as a song, and its lyrics as enhanced LRC, word by
 * word on the eighth notes. Both from one table, so the words land where the bars do.
 */
function soundtrack() {
	const beat = 60 / 90;
	const bar = 4 * beat;
	const chords = [
		[60, 64, 67],
		[55, 59, 62],
		[57, 60, 64],
		[53, 57, 60]
	];
	const lyrics = [
		'Read the CLAUDE.md before you touch a thing',
		'Check the git status first, see what the others bring',
		'Run the specs that you touched, the suite can wait till the end',
		'Stage your files by name, never “add all”, my friend',
		'Say what you expect before you time the run',
		'Break your fix, watch the new test fail, and then you’re done',
		'Count no tests and count no weeks, they’re wrong by tomorrow',
		'Name a thing for what it does, not a feeling that you borrow',
		'Commit each change on main, but never push it out',
		'Tell them what you ran, what you couldn’t, and your doubt'
	];
	const bars = lyrics.length + 2;
	const notes: [number, number, number][] = [];
	for (let b = 0; b < bars; b++) {
		const [root, third, fifth] = chords[b % chords.length];
		const at = b * bar;
		[
			root,
			third,
			fifth,
			root + 12,
			third + 12,
			fifth,
			third,
			root + 12
		].forEach((m, i) => notes.push([m + 12, at + (i * beat) / 2, 0.8]));
		notes.push(
			[root - 24, at, beat * 1.8],
			[root - 24, at + 2 * beat, beat * 1.8]
		);
	}
	// The last chord rings out.
	const [root, third, fifth] = chords[bars % chords.length];
	notes.push(
		[root, bars * bar, 2.5],
		[third, bars * bar, 2.5],
		[fifth, bars * bar, 2.5]
	);
	const samples = pluck(notes, bars * bar + 2.5);
	const loudest = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
	for (let i = 0; i < samples.length; i++) samples[i] *= 0.8 / loudest;

	const stamp = (s: number) =>
		`${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`;
	const lines = lyrics.map((line, i) => {
		const at = (i + 1) * bar;
		const words = line.split(' ');
		// Over the bar's first six eighths, the rest of it a breath.
		const step = (3 * beat) / words.length;
		return `[${stamp(at)}]${words.map((w, j) => `<${stamp(at + j * step)}>${w}`).join(' ')}`;
	});
	const tags = {
		INAM: 'Read Me First',
		IART: 'The Context Window',
		IPRD: 'Tokens of Affection'
	};
	return {
		wav: wavFile(samples, tags),
		lrc: [
			`[ti:${tags.INAM}]`,
			`[ar:${tags.IART}]`,
			`[al:${tags.IPRD}]`,
			...lines,
			`[${stamp((lyrics.length + 1) * bar)}]`,
			''
		].join('\n')
	};
}

{
	const dir = join(OUT, 'images-and-sound', 'claude-md');
	mkdirSync(dir, { recursive: true });
	const { wav: song, lrc } = soundtrack();
	writeFileSync(join(dir, 'read-me-first.wav'), song);
	writeFileSync(join(dir, 'read-me-first.lrc'), lrc);
	console.log('wrote music: images-and-sound/claude-md');
}

/**
 * Writes the music tour, songs-and-notes.md: the Spoken lyrics song as a WAV and its LRC beside
 * the page, in a music block, and the four-chord MIDI song as a JSON block that draws as a piano
 * roll. The song comes out of spoken-lyrics.json beside this script, written once by speak-lyrics.ts with Windows'
 * own speech engine, which a regenerate can't call.
 */
{
	const dir = join(OUT, 'images-and-sound', 'songs-and-notes');
	mkdirSync(dir, { recursive: true });
	const spoken = JSON.parse(
		readFileSync(join(import.meta.dirname, 'spoken-lyrics.json'), 'utf8')
	) as { sound: string; lyrics: string };
	writeFileSync(
		join(dir, 'spoken-lyrics.wav'),
		Buffer.from(spoken.sound.slice(spoken.sound.indexOf(',') + 1), 'base64')
	);
	writeFileSync(join(dir, 'spoken-lyrics.lrc'), spoken.lyrics);
	const fence = '```';
	const page = `# Songs and notes

Arbitrary UI can also play sound files and sound inside data. The music player is more of a tech demo than something you need to have, but it is a fully featured gimmick competent enough to play your local music library. A folder of music files becomes a playlist, it will display synchronized lyrics, and render MIDI data as a live piano roll.

All of it also works inside markdown documents such as this one.

## A song with its lyrics

${fence}music
songs-and-notes/spoken-lyrics.wav
songs-and-notes/spoken-lyrics.lrc
${fence}

The song is a WAV file beside your document, a recording made by Windows' speech engine. Its lyrics are an LRC file beside it, timed word by word from where the engine said each word starts. 

- Play it: the line being sung lights up word by word, and shows large under the waveform. A click on a line plays from there.
- The waveform marks where each line starts; a click on it jumps.
- Over the song, the spectrogram scrolls as it plays. There are a few alternative visualizations built in - **Bars**, **Scope**, **Tunnel**, **Stars** and **Birds**. They can be extended with custom shader files, you can get them from Shadertoy or write your own if you dare.
- You can **Full screen** the visualizer with lyrics on it.
- In the app, it plays on while you read and edit, and in the status bar once you open something else.

## A tune as notes

Four chords, as a MIDI file reads into JSON (Tone.js's format): each note a time, a length and a MIDI number, a track for each instrument. You don't configure anything, just open the right file. A MIDI song as data has a recognizable structure and the app knows it. So it draws as a piano roll, one row per pitch, and play on a small synth; 60 is middle C, C4. The individual notes are still data you can filter or make pie charts from, if that's your thing. Though I don't think the term "sheet music" originates from "spreadsheet".

${fence}json
${JSON.stringify(midiSong(), null, 2)}
${fence}

## Bringing your own

- A sound file (MP3, FLAC, WAV, Ogg, Opus, M4A) opens as a player with its tags, its cover and its lyrics. 
- A folder of songs plays as a playlist.
- A \`.lrc\` beside a song gives it lyrics, over the ones in its tags.
- A \`.frag\` in a music block is a visualizer of your own: the **CLAUDE.md with a soundtrack** example has one.
- A **Check quality** button that tries to determine if the file has the quality it claims to have. It's not audiophile grade but it can certainly point out accurately that the song you got from a free youtube downloader site has bad quality.
- There is also a video player. It will serve you if you need to quickly watch a screen recording from a bug report without opening another program. I'd still recomend VLC for your TV shows, because the app will only play what your browser can decode, which can differ by browser and OS.
`;
	const path = join(OUT, 'images-and-sound', 'songs-and-notes.md');
	const options = await resolveConfig(path);
	writeFileSync(path, await format(page, { ...options, filepath: path }));
	console.log('wrote music: images-and-sound/songs-and-notes');
}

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
