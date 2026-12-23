// Filesystem helpers shared by the DSH Host specs.
import { createHash } from 'node:crypto';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import type { HostBackend, HostFs, HostFsStat } from './host-files';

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

/** Finds the path with the exact spelling on disk, or undefined (a case-sensitive filesystem). */
function exactPath(path: string): string | undefined {
	const absolute = resolve(path);
	const drive = /^[A-Za-z]:[\\/]/.exec(absolute);
	// From the spec's own folder down: the system's folder for them may hold tens of thousands of others.
	const root =
		dirs.find((dir) => absolute === dir || absolute.startsWith(dir + sep))
		?? (drive ? drive[0] : '/');
	const rest = absolute.slice(root.length).split(/[\\/]/).filter(Boolean);
	let current = root;
	for (const part of rest) {
		let names: string[];
		try {
			names = readdirSync(current);
		} catch {
			return undefined;
		}
		const found = names.find((name) => name === part);
		if (!found) return undefined;
		current = join(current, found);
	}
	return existsSync(current) ? current : undefined;
}

function fsError(message: string, code: string): Error {
	return Object.assign(new Error(message), { code });
}

/** A small filesystem behind the DSH `ctx.fs` shape, with content-hash versions. */
function fakeFs(): HostFs {
	return {
		async resolve(path, options) {
			const absolute = isAbsolute(path)
				? resolve(path)
				: resolve(options?.cwd ?? '.', path);
			return exactPath(absolute) ?? absolute;
		},
		processPath: (target) => String(target),
		async stat(target, signal) {
			signal?.throwIfAborted();
			const path = String(target);
			try {
				if (exactPath(path) !== resolve(path)) return undefined;
				return statOfPath(path);
			} catch {
				return undefined;
			}
		},
		async readBytes(target, signal, maxBytes) {
			signal?.throwIfAborted();
			if (exactPath(String(target)) !== resolve(String(target)))
				throw new Error('not found');
			const data = readFileSync(String(target));
			if (data.byteLength > maxBytes)
				throw fsError('too large', 'FS_TOO_LARGE');
			return new Uint8Array(data);
		},
		async readByteRange(target, range, signal) {
			signal?.throwIfAborted();
			if (exactPath(String(target)) !== resolve(String(target)))
				throw new Error('not found');
			const data = readFileSync(String(target));
			return new Uint8Array(
				data.subarray(range.offset, range.offset + range.length)
			);
		},
		async writeText(target, content, expected) {
			const path = String(target);
			let exists = true;
			let current: HostFsStat | undefined;
			const canon = exactPath(path);
			if (canon === undefined) exists = false;
			try {
				if (!exists) throw new Error('missing');
				const info = statSync(path);
				exists = info.isFile();
				if (exists)
					current = {
						version: versionOf(path),
						type: 'file',
						size: info.size
					};
			} catch {
				exists = false;
			}
			const guard = expected as
				| { kind: 'createIfAbsent' }
				| { kind: 'replaceIfVersion'; version: string }
				| undefined;
			if (guard?.kind === 'createIfAbsent' && exists)
				throw fsError('file exists', 'FS_NOT_OBSERVED');
			if (
				guard?.kind === 'replaceIfVersion'
				&& (!exists || current?.version !== guard.version)
			)
				throw fsError('file changed on disk', 'FS_STALE_VERSION');
			mkdirSync(dirname(path), { recursive: true });
			writeFileSync(path, content);
			return { version: versionOf(path) };
		},
		async listDir(target) {
			if (exactPath(String(target)) !== resolve(String(target)))
				throw new Error('not found');
			return dirEntries(String(target));
		}
	};
}

/** Gives the Host's services for one Session, `session-1`, whose workspace is `root`. */
export function backend(root: string): HostBackend {
	return {
		fs: fakeFs(),
		scopeOf: (sessionId) =>
			Promise.resolve(
				sessionId === 'session-1'
					? { sessionId, workspaceRoot: root }
					: undefined
			)
	};
}
