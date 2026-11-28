// Builds EXIF in specs: a TIFF block as cameras write one, and a JPEG carrying it.
import {
	bytes,
	u16be,
	u16le,
	u32le
} from '@arbitrary-ui/core/infer/binary-testing';

/** Holds what a camera writes about a picture; each left out is left out of the block. */
export interface ExifFacts {
	make?: string;
	model?: string;
	/** Holds the time in EXIF's own form: "2024:05:01 14:22:10". */
	taken?: string;
	/** Holds the offset, "+02:00". */
	offset?: string;
	/** Adds exposure 1/250 s, f/2.8, ISO 400, 35 mm. */
	exposure?: boolean;
	/** Holds whole degrees and minutes north and east, and metres up. */
	gps?: { lat: [number, number]; lon: [number, number]; altitude: number };
}

type Entry = [tag: number, type: number, count: number, value: number[]];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0)).concat(0);
const rational = (...pairs: [number, number][]) =>
	pairs.flatMap(([n, d]) => [...u32le(n), ...u32le(d)]);

/**
 * Builds a little-endian TIFF block as EXIF writes one: IFD0 (Make, Model, pointers), the EXIF IFD and
 * the GPS IFD, each holding what `facts` gives.
 */
export function exifBlock(facts: ExifFacts): Uint8Array {
	const exif: Entry[] = [];
	if (facts.exposure)
		exif.push(
			[0x829a, 5, 1, rational([1, 250])],
			[0x829d, 5, 1, rational([28, 10])],
			[0x8827, 3, 1, u16le(400).concat(0, 0)]
		);
	if (facts.taken) exif.push([0x9003, 2, 0, ascii(facts.taken)]);
	if (facts.offset) exif.push([0x9011, 2, 0, ascii(facts.offset)]);
	if (facts.exposure) exif.push([0x920a, 5, 1, rational([35, 1])]);
	const g = facts.gps;
	const gps: Entry[] = g
		? [
				[0x0001, 2, 2, ascii('N').concat(0, 0)],
				[0x0002, 5, 3, rational([g.lat[0], 1], [g.lat[1], 1], [0, 1])],
				[0x0003, 2, 2, ascii('E').concat(0, 0)],
				[0x0004, 5, 3, rational([g.lon[0], 1], [g.lon[1], 1], [0, 1])],
				[0x0006, 5, 1, rational([g.altitude, 1])]
			]
		: [];
	// Laid out after the header: IFD0, then the EXIF IFD, then GPS, then values too long for an entry.
	const ifd0: Entry[] = [
		...(facts.make ? [[0x010f, 2, 0, ascii(facts.make)] as Entry] : []),
		...(facts.model ? [[0x0110, 2, 0, ascii(facts.model)] as Entry] : []),
		[0x8769, 4, 1, []],
		...(gps.length ? [[0x8825, 4, 1, []] as Entry] : [])
	];
	const ifdSize = (e: Entry[]) => 2 + e.length * 12 + 4;
	const exifAt = 8 + ifdSize(ifd0);
	const gpsAt = exifAt + ifdSize(exif);
	let dataAt = gpsAt + (gps.length ? ifdSize(gps) : 0);
	const data: number[] = [];
	const write = (entries: Entry[]) => {
		const out = [...u16le(entries.length)];
		for (const [tag, type, count, value] of entries) {
			const n = type === 2 && count === 0 ? value.length : count;
			let field: number[];
			if (tag === 0x8769) field = u32le(exifAt);
			else if (tag === 0x8825) field = u32le(gpsAt);
			else if (value.length <= 4) field = [...value, 0, 0, 0, 0].slice(0, 4);
			else {
				field = u32le(dataAt);
				data.push(...value);
				dataAt += value.length;
			}
			out.push(...u16le(tag), ...u16le(type), ...u32le(n), ...field);
		}
		return out.concat(0, 0, 0, 0);
	};
	return bytes(
		'II',
		[42, 0],
		u32le(8),
		write(ifd0),
		write(exif),
		gps.length ? write(gps) : [],
		data
	);
}

/**
 * Builds a TIFF file a browser can't draw: one IFD0 entry, and when `thumbnail` is given an IFD1
 * pointing at it as JPEG, as cameras store a preview.
 */
export function tiffWith(thumbnail?: Uint8Array): Uint8Array {
	const entry = (tag: number, type: number, value: number[]) => [
		...u16le(tag),
		...u16le(type),
		...u32le(1),
		...value
	];
	const ifd1At = thumbnail ? 8 + 2 + 12 + 4 : 0;
	const jpegAt = ifd1At + 2 + 2 * 12 + 4;
	return bytes(
		'II',
		[42, 0],
		u32le(8),
		u16le(1),
		entry(0x0100, 3, [1, 0, 0, 0]),
		u32le(ifd1At),
		thumbnail
			? bytes(
					u16le(2),
					entry(0x0201, 4, u32le(jpegAt)),
					entry(0x0202, 4, u32le(thumbnail.length)),
					u32le(0),
					thumbnail
				)
			: []
	);
}

/** Puts the EXIF into a JPEG as an APP1 segment right after its start. */
export function withExif(jpeg: Uint8Array, facts: ExifFacts): Uint8Array {
	const exif = exifBlock(facts);
	return bytes(
		jpeg.subarray(0, 2),
		[0xff, 0xe1],
		u16be(2 + 6 + exif.length),
		'Exif\0\0',
		exif,
		jpeg.subarray(2)
	);
}
