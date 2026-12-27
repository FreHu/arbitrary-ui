// Tells a password-protected Office file from the other files kept in an OLE compound file, the container
// of Office 97–2003 (MS-CFB): Office puts what it encrypts into one too, whatever the file is called.

/** Holds the size of the header, which states where the rest is. */
const HEADER = 512;
/** Counts the sectors of the FAT the header lists itself; the rest are listed in a chain of their own. */
const IN_HEADER = 109;
/** Starts the sector numbers that stand for something else, such as the end of a chain. */
const NO_SECTOR = 0xfffffffa;
/** Holds the size of a directory entry. */
const ENTRY = 128;
/** Stops at this many sectors of a directory: Office writes a few. */
const MAX_SECTORS = 1000;

/** Lists the names in a compound file's directory: all it reads of one cut short or damaged. */
async function directoryNames(file: Blob): Promise<string[]> {
	const read = async (at: number, size: number) => {
		const bytes = await file.slice(at, at + size).arrayBuffer();
		// Past the end of a file cut short nothing follows.
		return bytes.byteLength === size ? new DataView(bytes) : undefined;
	};
	const header = await read(0, HEADER);
	if (!header) return [];
	// Sectors are 512 or 4096 bytes: another size is damage, which could send a chain around forever.
	const shift = header.getUint16(30, true);
	if (shift !== 9 && shift !== 12) return [];
	const size = 2 ** shift;
	const offsetOf = (sector: number) => (sector + 1) * size;
	const numberAt = async (sector: number, index: number) =>
		(await read(offsetOf(sector) + index * 4, 4))?.getUint32(0, true)
		?? NO_SECTOR;
	/** Finds the sector holding part `n` of the FAT. */
	const fatSector = async (n: number) => {
		if (n < IN_HEADER) return header.getUint32(76 + n * 4, true);
		// Each sector of the chain ends with the number of the next.
		const each = size / 4 - 1;
		let sector = header.getUint32(68, true);
		for (let i = n - IN_HEADER; i >= each && sector < NO_SECTOR; i -= each)
			sector = await numberAt(sector, each);
		return sector < NO_SECTOR
			? numberAt(sector, (n - IN_HEADER) % each)
			: NO_SECTOR;
	};
	const names: string[] = [];
	const utf16 = new TextDecoder('utf-16le');
	let sector = header.getUint32(48, true);
	for (let i = 0; i < MAX_SECTORS && sector < NO_SECTOR; i++) {
		const entries = await read(offsetOf(sector), size);
		if (!entries) break;
		for (let at = 0; at + ENTRY <= size; at += ENTRY) {
			// The length counts the name's closing zero; an unused entry has none.
			const length = Math.min(entries.getUint16(at + 64, true), 64) - 2;
			if (length > 0)
				names.push(utf16.decode(new Uint8Array(entries.buffer, at, length)));
		}
		const fat = await fatSector(Math.floor(sector / (size / 4)));
		sector =
			fat < NO_SECTOR ? await numberAt(fat, sector % (size / 4)) : NO_SECTOR;
	}
	return names;
}

/**
 * Tells whether a compound file is an Office file encrypted with a password (MS-OFFCRYPTO, §2.3.4). An old
 * workbook isn't, even one with a password of its own or with such a file inside it.
 */
export async function isPasswordProtected(file: Blob): Promise<boolean> {
	const names = new Set(await directoryNames(file));
	return (
		names.has('EncryptedPackage')
		&& names.has('EncryptionInfo')
		&& !names.has('Workbook')
		&& !names.has('Book')
	);
}
