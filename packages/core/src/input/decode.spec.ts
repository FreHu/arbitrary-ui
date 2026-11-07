import { afterAll, describe, expect, it } from 'vitest';
import { audioOf } from '../infer/audio';
import { parseResponse } from '../infer/wire';
import { decodeBytes, readAs, readFile, readFiles, sampleLine } from './decode';
import { install, uninstall } from '../plugins';
import { musicCore } from '../infer/music';

// Songs and lyrics among the files: music's file types.
install(musicCore);
afterAll(() => uninstall('music'));

/** Text as a single-byte encoding writes it, from that encoding's own decoding table. */
function encode(text: string, encoding: string): Uint8Array {
	const table = new TextDecoder(encoding).decode(
		Uint8Array.from({ length: 256 }, (_, i) => i)
	);
	return Uint8Array.from([...text], (c) => {
		const b = table.indexOf(c);
		if (b < 0) throw new Error(`${c} not in ${encoding}`);
		return b;
	});
}

const CSV = [
	'datum;protistrana;částka;poznámka',
	'2026-09-01;Žluťoučký kůň s.r.o.;-1250,00;nájem kanceláře',
	'2026-09-03;Městská knihovna;-120,50;členský příspěvek',
	'2026-09-12;Řeznictví U Dvořáků;-89,90;oběd pro tým'
].join('\n');

describe('decodeBytes', () => {
	it('reads valid UTF-8 as UTF-8, sure of it', () => {
		const d = decodeBytes(new TextEncoder().encode(CSV));
		expect([d.text, d.encoding, d.by]).toEqual([CSV, 'utf-8', 'utf-8']);
	});

	it('goes by a byte-order mark', () => {
		const d = decodeBytes(Uint8Array.from([0xff, 0xfe, 0x41, 0, 0x42, 0]));
		expect([d.text, d.encoding, d.by]).toEqual(['AB', 'utf-16le', 'bom']);
	});

	it('guesses a Czech export in Windows-1250, with the other candidates', () => {
		const d = decodeBytes(encode(CSV, 'windows-1250'));
		expect([d.text, d.encoding, d.by]).toEqual([CSV, 'windows-1250', 'guess']);
		expect(d.candidates!.length).toBeGreaterThan(1);
	});

	it('reads again as the encoding picked, keeping the candidates', () => {
		const bytes = encode(CSV, 'windows-1250');
		const f = { name: 'a.csv', bytes, decoded: decodeBytes(bytes) };
		const again = readAs(f, 'iso-8859-2');
		expect(again.decoded.by).toBe('chosen');
		expect(again.decoded.candidates).toEqual(f.decoded.candidates);
		// Latin-2 places š, ť and ž elsewhere than Windows-1250.
		expect(again.decoded.text).not.toBe(CSV);
	});
});

describe('sampleLine', () => {
	it('is the line with the most beyond ASCII, cut short', () => {
		expect(sampleLine(CSV, 12)).toBe('2026-09-01;Ž…');
		expect(sampleLine('a;b\n1;2')).toBeUndefined();
	});
});

describe('readFile', () => {
	it('reads a sound file as a document naming it, with its tags: the sound is read back from the file', async () => {
		// An MP3 with an ID3v2.3 tag holding its title.
		const title = [...'Intro'].map((c) => c.charCodeAt(0));
		const frame = [0x54, 0x49, 0x54, 0x32, 0, 0, 0, 6, 0, 0, 0, ...title];
		const bytes = new Uint8Array([
			...[0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, frame.length],
			...frame
		]);
		const file = new File([bytes], 'intro.mp3');
		const read = await readFile(file);
		const doc = parseResponse(read.decoded.text).value as Record<
			string,
			string
		>;
		expect(doc).toEqual({ sound: 'intro.mp3', title: 'Intro' });
		expect(audioOf(doc.sound)).toMatchObject({ local: true, format: 'MP3' });
		expect(read.file).toBe(file);
		expect(read.bytes).toHaveLength(0);
	});
});

describe('readFiles', () => {
	it('skips a file the browser cannot read, with the reason, and reads the rest', async () => {
		const gone = new File(['{}'], 'gone.json');
		gone.arrayBuffer = () =>
			Promise.reject(
				new DOMException(
					'The requested file could not be read.',
					'NotReadableError'
				)
			);
		const { read, unreadable } = await readFiles([
			new File(['{"a":1}'], 'a.json'),
			gone
		]);
		expect(read.map((f) => [f.name, f.decoded.text])).toEqual([
			['a.json', '{"a":1}']
		]);
		expect(unreadable).toEqual([
			{ name: 'gone.json', error: 'The requested file could not be read.' }
		]);
	});
});
