// Filesystem helpers shared by the DSH Host specs.
import { createHash } from 'node:crypto';
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { HostFsStat } from './host-files';

const dirs: string[] = [];

export function tempDir(prefix = 'dsh-arbitrary-ui-'): string {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	dirs.push(dir);
	return dir;
}

export function removeTempDirs(): void {
	for (const dir of dirs.splice(0))
		rmSync(dir, { recursive: true, force: true });
}

export function writeUnder(
	root: string,
	path: string,
	text: string | Uint8Array
): void {
	const file = join(root, ...path.split('/'));
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, text);
}

export const versionOf = (file: string) =>
	createHash('sha256').update(readFileSync(file)).digest('hex');

export function statOfPath(path: string): HostFsStat | undefined {
	try {
		const info = statSync(path);
		if (info.isDirectory()) return { version: 'dir', type: 'directory' };
		if (!info.isFile()) return { version: 'other', type: 'other' };
		return { version: versionOf(path), type: 'file', size: info.size };
	} catch {
		return undefined;
	}
}

export function dirEntries(path: string) {
	return readdirSync(path, { withFileTypes: true }).map((entry) => ({
		name: entry.name,
		type: entry.isDirectory() ? 'directory' : 'file'
	}));
}
