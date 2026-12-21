/**
 * Writes Parquet's examples to packages/parquet/src/examples/. Deterministic: re-running produces
 * identical files. `npm run examples` runs it after the app's own.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parquetWriteBuffer } from 'hyparquet-writer';
import type { SchemaElement } from 'hyparquet';
import {
	cents,
	DAY,
	MINUTE,
	random,
	round
} from '../../../scripts/lib/random-data.ts';

const OUT = join(import.meta.dirname, '..', 'src', 'examples');

const STATIONS = [
	'Main Station',
	'Old Town Square',
	'University',
	'Riverside',
	'Exhibition Grounds',
	'Castle Gate',
	'Tech Park',
	'Harbor'
];

/**
 * Builds a bike-share's trip export, the kind of table a data team keeps in Parquet: thousands of
 * rows, ids that come as INT64, instants with a time zone, distances and fares, and a column of
 * tags that is a list per row.
 */
function bikeTrips() {
	const r = random(71);
	const start = Date.UTC(2026, 4, 1);
	const trips = Array.from({ length: 5000 }, (_, i) => {
		const from = r.pick(STATIONS);
		const to = r.chance(0.2) ? from : r.pick(STATIONS);
		const minutes = Math.max(2, Math.round(4 + r.small() * 70));
		const member = r.chance(0.65);
		const electric = r.chance(0.35);
		const started = r.time(
			start + Math.floor((i * 31 * DAY) / 5000),
			(DAY / 5000) * 31,
			1000
		);
		return {
			trip: BigInt(880_000_000 + i),
			started: new Date(started),
			ended: new Date(started + minutes * MINUTE + r.int(0, 59) * 1000),
			from,
			to,
			km: round(from === to ? r.between(0.5, 4) : r.between(1, 9), 2),
			bike: electric ? 'electric' : 'classic',
			member,
			fare: cents((member ? 0 : 1.2) + minutes * (electric ? 0.25 : 0.12)),
			tags: [
				...(minutes > 45 ? ['long ride'] : []),
				...(from === to ? ['round trip'] : []),
				...(r.chance(0.03) ? ['reported damage'] : [])
			]
		};
	});
	const column = <K extends keyof (typeof trips)[number]>(name: K) =>
		trips.map((t) => t[name]);
	return parquetWriteBuffer({
		codec: 'SNAPPY',
		columnData: [
			{ name: 'trip', data: column('trip'), type: 'INT64' },
			{ name: 'started', data: column('started'), type: 'TIMESTAMP' },
			{ name: 'ended', data: column('ended'), type: 'TIMESTAMP' },
			{ name: 'from_station', data: column('from'), type: 'STRING' },
			{ name: 'to_station', data: column('to'), type: 'STRING' },
			{ name: 'distance_km', data: column('km'), type: 'DOUBLE' },
			{ name: 'bike_type', data: column('bike'), type: 'STRING' },
			{ name: 'member', data: column('member'), type: 'BOOLEAN' },
			{ name: 'fare_eur', data: column('fare'), type: 'DOUBLE' },
			{ name: 'tags', data: column('tags') }
		]
	});
}

const path = join(OUT, 'tables', 'bike-trips.parquet');
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, new Uint8Array(bikeTrips()));
console.log('wrote parquet: tables/bike-trips');

// The files "Parquet's awkward types" embeds, beside it in tables/awkward-parquet-types/.
const AWKWARD = join(OUT, 'tables', 'awkward-parquet-types');
const REPO = join(import.meta.dirname, '..', '..', '..');
const WRITERS = join(import.meta.dirname, '..', 'src', 'infer', 'writers');

/** Holds a picture's or a sound's bytes and the name it was loaded from, as Hugging Face's datasets store one. */
const MEDIA_SCHEMA = (name: string): SchemaElement[] => [
	{ name, repetition_type: 'OPTIONAL', num_children: 2 },
	{ name: 'bytes', type: 'BYTE_ARRAY', repetition_type: 'OPTIONAL' },
	{
		name: 'path',
		type: 'BYTE_ARRAY',
		converted_type: 'UTF8',
		repetition_type: 'OPTIONAL'
	}
];
const text = (name: string): SchemaElement => ({
	name,
	type: 'BYTE_ARRAY',
	converted_type: 'UTF8',
	repetition_type: 'OPTIONAL'
});
const classLabel = (name: string): SchemaElement => ({
	name,
	type: 'INT64',
	repetition_type: 'OPTIONAL'
});

/** Writes the metadata Hugging Face's datasets write: each column's feature, a label's class names among them. */
const features = (f: Record<string, unknown>) => [
	{ key: 'huggingface', value: JSON.stringify({ info: { features: f } }) }
];

/** Builds a picture dataset of the site's hero screenshots: each a picture, its view and its theme as class labels. */
function screenshots() {
	const views = ['compared', 'grouped', 'sorted', 'text'];
	const themes = ['light', 'dark'];
	const shots = [
		'compared',
		'grouped',
		'grouped-phone',
		'sorted',
		'text'
	].flatMap((shot) =>
		themes.map((theme) => {
			const file = `${shot}-${theme}.webp`;
			return {
				image: {
					bytes: new Uint8Array(
						readFileSync(join(REPO, 'apps', 'web', 'static', 'hero', file))
					),
					path: file
				},
				view: BigInt(views.indexOf(shot.replace('-phone', ''))),
				theme: BigInt(themes.indexOf(theme)),
				layout: shot.endsWith('-phone') ? 'phone' : 'desktop'
			};
		})
	);
	return parquetWriteBuffer({
		columnData: [
			{ name: 'image', data: shots.map((s) => s.image) },
			{ name: 'view', data: shots.map((s) => s.view) },
			{ name: 'theme', data: shots.map((s) => s.theme) },
			{ name: 'layout', data: shots.map((s) => s.layout) }
		],
		schema: [
			{ name: 'root', num_children: 4 },
			...MEDIA_SCHEMA('image'),
			classLabel('view'),
			classLabel('theme'),
			text('layout')
		],
		kvMetadata: features({
			image: { _type: 'Image' },
			view: { names: views, _type: 'ClassLabel' },
			theme: { names: themes, _type: 'ClassLabel' },
			layout: { dtype: 'string', _type: 'Value' }
		})
	});
}

/**
 * Cuts a mono 8-bit WAV file from `from` seconds to `to` (its end, unset): its format as it is, a new
 * header for the samples kept.
 */
function wavSlice(wav: Uint8Array, from: number, to?: number): Uint8Array {
	const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
	let fmt: Uint8Array | undefined;
	let data: Uint8Array | undefined;
	for (let at = 12; at + 8 <= wav.length;) {
		const id = String.fromCharCode(...wav.subarray(at, at + 4));
		const size = view.getUint32(at + 4, true);
		if (id === 'fmt ') fmt = wav.subarray(at + 8, at + 8 + size);
		if (id === 'data') data = wav.subarray(at + 8, at + 8 + size);
		at += 8 + size + (size % 2);
	}
	if (!fmt || !data) throw new Error('not a WAV file');
	const bytesPerSecond = new DataView(fmt.buffer, fmt.byteOffset).getUint32(
		8,
		true
	);
	const kept = data.subarray(
		Math.round(from * bytesPerSecond),
		to === undefined ? data.length : Math.round(to * bytesPerSecond)
	);
	const out = new Uint8Array(12 + 8 + fmt.length + 8 + kept.length);
	const w = new DataView(out.buffer);
	const ascii = (at: number, s: string) =>
		out.set(new TextEncoder().encode(s), at);
	ascii(0, 'RIFF');
	w.setUint32(4, out.length - 8, true);
	ascii(8, 'WAVE');
	ascii(12, 'fmt ');
	w.setUint32(16, fmt.length, true);
	out.set(fmt, 20);
	ascii(20 + fmt.length, 'data');
	w.setUint32(24 + fmt.length, kept.length, true);
	out.set(kept, 28 + fmt.length);
	return out;
}

/** Reads an LRC file's lines: each line's start in seconds and its words without their timings. */
function lrcLines(lrc: string) {
	return [...lrc.matchAll(/^\[(\d+):(\d+\.\d+)\](.*)$/gm)].map((m) => ({
		start: Number(m[1]) * 60 + Number(m[2]),
		sentence: m[3].replace(/<[^>]*>/g, '').trim()
	}));
}

/** Builds a speech dataset from the spoken lyrics: a clip per line, its sentence and its speaker. */
function speech() {
	const dir = join(
		REPO,
		'packages',
		'music',
		'src',
		'examples',
		'images-and-sound',
		'songs-and-notes'
	);
	const wav = new Uint8Array(readFileSync(join(dir, 'spoken-lyrics.wav')));
	const lrc = readFileSync(join(dir, 'spoken-lyrics.lrc'), 'utf8');
	const speaker = /^\[ar:(.*)\]$/m.exec(lrc)?.[1] ?? '';
	const lines = lrcLines(lrc);
	const clips = lines.map((l, i) => {
		const end = lines[i + 1]?.start;
		const bytes = wavSlice(wav, l.start, end);
		return {
			audio: { bytes, path: `line-${i + 1}.wav` },
			sentence: l.sentence,
			speaker,
			start_s: l.start,
			duration_s: round((bytes.length - 44) / 8000, 2)
		};
	});
	const column = <K extends keyof (typeof clips)[number]>(name: K) =>
		clips.map((c) => c[name]);
	return {
		clips,
		buffer: parquetWriteBuffer({
			columnData: [
				{ name: 'audio', data: column('audio') },
				{ name: 'sentence', data: column('sentence') },
				{ name: 'speaker', data: column('speaker') },
				{ name: 'start_s', data: column('start_s') },
				{ name: 'duration_s', data: column('duration_s') }
			],
			schema: [
				{ name: 'root', num_children: 5 },
				...MEDIA_SCHEMA('audio'),
				text('sentence'),
				text('speaker'),
				{ name: 'start_s', type: 'DOUBLE', repetition_type: 'OPTIONAL' },
				{ name: 'duration_s', type: 'DOUBLE', repetition_type: 'OPTIONAL' }
			],
			kvMetadata: features({
				audio: { sampling_rate: 8000, _type: 'Audio' },
				sentence: { dtype: 'string', _type: 'Value' }
			})
		})
	};
}

/** Builds plain binary columns, as other writers store a file's bytes: a picture, a sound, bytes that aren't text, text. */
function rawBytes(clip: Uint8Array) {
	const thumb = new Uint8Array(
		readFileSync(
			join(REPO, 'apps', 'web', 'static', 'hero', 'grouped-phone-light.webp')
		)
	);
	const digest = Uint8Array.from({ length: 32 }, (_, i) => (i * 73 + 11) % 256);
	const note = new TextEncoder().encode(
		'Bytes with no annotation that say they are text.'
	);
	const bytes = (name: string): SchemaElement => ({
		name,
		type: 'BYTE_ARRAY',
		repetition_type: 'OPTIONAL'
	});
	return parquetWriteBuffer({
		columnData: [
			{ name: 'thumb', data: [thumb] },
			{ name: 'clip', data: [clip] },
			{ name: 'digest', data: [digest] },
			{ name: 'note', data: [note] }
		],
		schema: [
			{ name: 'root', num_children: 4 },
			bytes('thumb'),
			bytes('clip'),
			bytes('digest'),
			bytes('note')
		]
	});
}

mkdirSync(AWKWARD, { recursive: true });
// Copies of the writers' files, which a spec holds equal: a run of write.py shows on the page.
for (const [from, to] of [
	['duckdb.parquet', 'awkward-types.parquet'],
	['duckdb-interval.parquet', 'interval.parquet'],
	['duckdb-variant.parquet', 'variant.parquet']
])
	copyFileSync(join(WRITERS, from), join(AWKWARD, to));
writeFileSync(
	join(AWKWARD, 'screenshots.parquet'),
	new Uint8Array(screenshots())
);
const spoken = speech();
writeFileSync(join(AWKWARD, 'speech.parquet'), new Uint8Array(spoken.buffer));
writeFileSync(
	join(AWKWARD, 'raw-bytes.parquet'),
	new Uint8Array(rawBytes(spoken.clips[0].audio.bytes))
);
console.log('wrote parquet: tables/awkward-parquet-types/');
