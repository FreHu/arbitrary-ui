import { describe, expect, it } from 'vitest';
import { isPasswordProtected } from './compound-file';
import { compoundFile, PROTECTED } from './compound-file-testing';
import { readFile } from './decode';

const file = (
	streams: readonly string[],
	name = 'budget.xlsx',
	o?: Parameters<typeof compoundFile>[1]
) => new File([compoundFile(streams, o)], name);

describe('isPasswordProtected', () => {
	it('is told by the entries of the directory, over several sectors', async () => {
		expect(await isPasswordProtected(file(PROTECTED))).toBe(true);
	});

	it('finds the directory past the first bytes of a big file', async () => {
		// 8 MB: the header alone no longer lists every sector of the FAT.
		const big = file(PROTECTED, 'budget.xlsx', { before: 16_000 });
		expect(await isPasswordProtected(big)).toBe(true);
	});

	it('is not an old workbook, protected or holding a protected file', async () => {
		expect(await isPasswordProtected(file(['Workbook']))).toBe(false);
		expect(await isPasswordProtected(file(['Book', ...PROTECTED]))).toBe(false);
	});

	it('goes by no name written elsewhere in the file', async () => {
		const bytes = compoundFile(['Workbook'], { before: 4 });
		bytes.set(
			[...'EncryptedPackage EncryptionInfo'].flatMap((c) => [
				c.charCodeAt(0),
				0
			]),
			600
		);
		expect(await isPasswordProtected(new File([bytes], 'a.xls'))).toBe(false);
	});

	it('is false for a file cut short or that loops', async () => {
		const bytes = compoundFile(PROTECTED);
		expect(await isPasswordProtected(new Blob([bytes.slice(0, 600)]))).toBe(
			false
		);
		// Every sector is followed by the first, where the directory starts.
		const loop = compoundFile(['Workbook']);
		loop.fill(0, 512 * 3);
		expect(await isPasswordProtected(new Blob([loop]))).toBe(false);
		// Sectors of one byte.
		const tiny = compoundFile(PROTECTED, { before: 16_000 });
		tiny[30] = 0;
		expect(await isPasswordProtected(new Blob([tiny]))).toBe(false);
	});
});

describe('readFile: a password-protected file', () => {
	it('says so, a workbook by its name and any other as a file', async () => {
		const errorOf = async (name: string) =>
			(await readFile(file(PROTECTED, name))).error;
		const workbook =
			"This workbook is password-protected and can't be opened here.";
		expect(await errorOf('budget.xlsx')).toBe(workbook);
		expect(await errorOf('budget.XLSM')).toBe(workbook);
		expect(await errorOf('letter.docx')).toBe(
			"This file is password-protected and can't be opened here."
		);
	});

	it('leaves an old workbook its own message', async () => {
		expect((await readFile(file(['Workbook'], 'old.xls'))).error).toContain(
			"XLS files aren't read here"
		);
	});
});
