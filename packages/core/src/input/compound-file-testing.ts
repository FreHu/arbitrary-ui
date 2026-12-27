// Builds OLE compound files for specs: a directory with the entries given, nothing in their streams.
import { bytes, u16le, u32le, zeros } from '../infer/binary-testing';

const SECTOR = 512;
const END = 0xfffffffe;
const FREE = 0xffffffff;
const FAT = 0xfffffffd;
/** Counts the sectors one FAT sector lists, and the FAT sectors the header does. */
const PER_FAT = SECTOR / 4;
const IN_HEADER = 109;

/** Writes one directory entry: its name in UTF-16, and its kind (5 the root, 2 a stream). */
function entry(name: string, kind: number): number[] {
	const text = [...name].flatMap((c) => u16le(c.charCodeAt(0)));
	return [
		...text,
		...zeros(64 - text.length),
		...u16le(text.length + 2),
		kind,
		...zeros(61)
	];
}

/**
 * Builds a compound file whose directory lists `streams`, its sectors one apart, the first after `before`
 * sectors of something else. The FAT is at the end, as a writer that adds it last leaves it.
 */
export function compoundFile(
	streams: readonly string[],
	{ before = 0 }: { before?: number } = {}
): Uint8Array<ArrayBuffer> {
	const directory = [
		entry('Root Entry', 5),
		...streams.map((s) => entry(s, 2))
	];
	while (directory.length % 4) directory.push(zeros(128));
	const sectors = directory.length / 4;
	const at = (i: number) => before + i * 2;
	const content = before + sectors * 2;
	// The FAT lists itself and what lists it too, so its size is found by trying.
	let fats = 1;
	let difats = 0;
	const total = () => content + fats + difats;
	while (fats * PER_FAT < total()) {
		fats++;
		difats = Math.ceil(Math.max(0, fats - IN_HEADER) / (PER_FAT - 1));
	}
	const fatAt = (i: number) => content + i;
	const difatAt = (i: number) => content + fats + i;
	const out = new Uint8Array(SECTOR * (1 + total()));
	const put = (sector: number, data: number[]) =>
		out.set(data, SECTOR * (sector + 1));
	const listed = (from: number, count: number) =>
		Array.from({ length: count }, (_, i) =>
			u32le(from + i < fats ? fatAt(from + i) : FREE)
		).flat();
	out.set(
		bytes(
			[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1],
			zeros(16),
			u16le(0x3e),
			u16le(3),
			u16le(0xfffe),
			u16le(9),
			u16le(6),
			zeros(10),
			u32le(fats),
			u32le(at(0)),
			zeros(4),
			u32le(4096),
			u32le(END),
			zeros(4),
			u32le(difats ? difatAt(0) : END),
			u32le(difats),
			listed(0, IN_HEADER)
		)
	);
	for (let i = 0; i < sectors; i++)
		put(at(i), directory.slice(i * 4, i * 4 + 4).flat());
	const next = new Array<number>(fats * PER_FAT).fill(FREE);
	for (let i = 0; i < sectors; i++)
		next[at(i)] = i + 1 < sectors ? at(i + 1) : END;
	for (let i = 0; i < fats; i++) next[fatAt(i)] = FAT;
	for (let i = 0; i < fats; i++)
		put(fatAt(i), next.slice(i * PER_FAT, (i + 1) * PER_FAT).flatMap(u32le));
	for (let i = 0; i < difats; i++)
		put(difatAt(i), [
			...listed(IN_HEADER + i * (PER_FAT - 1), PER_FAT - 1),
			...u32le(i + 1 < difats ? difatAt(i + 1) : END)
		]);
	return out;
}

/** Lists what Office writes in a file it encrypts, in order (MS-OFFCRYPTO, §2.3.4). */
export const PROTECTED = [
	'EncryptedPackage',
	'\x06DataSpaces',
	'Version',
	'DataSpaceMap',
	'DataSpaceInfo',
	'StrongEncryptionDataSpace',
	'TransformInfo',
	'StrongEncryptionTransform',
	'\x06Primary',
	'EncryptionInfo'
];
