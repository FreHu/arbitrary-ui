// Makes a fresh folder on disk for each spec, and writes data files into it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeEach } from 'vitest';
import type { ReadOptions } from './export-file';

/** Makes a fresh folder on disk, for the caller to remove. */
export const tempDir = () => mkdtempSync(join(tmpdir(), 'arbitrary-ui-cli-'));

export class TempFolder {
	/** Holds where `write` puts files: a new folder before each spec; a spec may point it below. */
	dir = '';

	constructor() {
		const made: string[] = [];
		beforeEach(() => {
			made.push((this.dir = tempDir()));
		});
		// After all, not after each: a spec may read what an earlier one wrote.
		afterAll(() => {
			for (const dir of made)
				rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
		});
	}

	/** Writes the files into `dir`, a name with slashes into its folders; the path of the first, the data file. */
	write(files: Record<string, string | Uint8Array>): string {
		for (const [name, text] of Object.entries(files)) {
			mkdirSync(dirname(join(this.dir, name)), { recursive: true });
			writeFileSync(join(this.dir, name), text);
		}
		return join(this.dir, Object.keys(files)[0]);
	}

	/** Writes the files into `dir`; the path of each, in order. */
	writeAll(files: Record<string, string>): string[] {
		this.write(files);
		return Object.keys(files).map((name) => join(this.dir, name));
	}
}

/** Lists the encodings Windows PowerShell saves text in, with what writes each. */
export const POWERSHELL: [string, (text: string) => Buffer][] = [
	['UTF-8 with a mark', (text) => Buffer.from(`\uFEFF${text}`, 'utf8')],
	['UTF-16', (text) => Buffer.from(`\uFEFF${text}`, 'utf16le')]
];

/** Builds reading options with the sidecars on and the UI in English, and `more` over them. */
export const options = <O extends ReadOptions>(more: Partial<O> = {}): O =>
	({
		sidecars: true,
		language: 'en',
		...more
	}) as O;
