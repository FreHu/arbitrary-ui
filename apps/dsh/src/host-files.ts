// Host-side file operations behind the plugin's RPC channel: sidecars, embeds, links and writes.
// The tests drive these with a fake filesystem; the plugin wires them to DSH's `ctx.fs`.
import { extensionOf } from '@arbitrary-ui/core/input/file-name';
import {
	folderPath,
	inFolder,
	linkInFolder,
	linkTarget
} from '@arbitrary-ui/core/input/folder-path';
import {
	readFolderAui,
	type FolderAui,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';
import { localSchemaPath } from '@arbitrary-ui/core/input/sidecar';
import {
	besideSchema,
	schemaFiles
} from '@arbitrary-ui/core/infer/schema/schema-refs';
import { dirname, isAbsolute, join, normalize, relative } from 'node:path';
import type { ResolvedFile } from './resolved';
import { decodeUtf8Text, TEXT_LIMIT } from './text';

export type { ResolvedFile } from './resolved';

export interface HostFsStat {
	version: string;
	type: 'file' | 'directory' | 'other';
	size?: number;
}

export interface HostFs {
	resolve(
		path: string,
		options?: { cwd?: string; signal?: AbortSignal }
	): Promise<unknown>;
	stat(target: unknown, signal?: AbortSignal): Promise<HostFsStat | undefined>;
	readBytes(
		target: unknown,
		signal: AbortSignal | undefined,
		maxBytes: number
	): Promise<Uint8Array>;
	readByteRange?(
		target: unknown,
		range: { offset: number; length: number },
		signal?: AbortSignal
	): Promise<Uint8Array>;
	writeText?(
		target: unknown,
		content: string,
		expected?: unknown,
		signal?: AbortSignal,
		sandboxPolicy?: unknown
	): Promise<{ version?: string }>;
	listDir(
		target: unknown,
		signal?: AbortSignal
	): Promise<{ name: string; type: string }[]>;
	processPath(target: unknown): string;
}

export interface WorkspaceScope {
	sessionId: string;
	workspaceRoot: string;
}

export interface HostBackend {
	fs?: HostFs;
	scopeOf?: (
		sessionId: string,
		signal?: AbortSignal
	) => Promise<WorkspaceScope | undefined>;
	sandboxPolicyFor?: (sessionId: string) => unknown;
}

export interface BesideRequest {
	sessionId: string;
	path: string;
	/** The start of the data text, enough for a `"$schema"` the file names. */
	head?: string;
	/** The sidecar names the client's file-type registry gives this data file. */
	names: { aui: string; css: string; schema: string };
	/** The companion file's name, when the file's type has one. */
	companion?: string;
}

export interface ResolveRequest {
	sessionId: string;
	path: string;
	requestPath: string;
}

export interface LinkRequest {
	sessionId: string;
	path: string;
	href: string;
}

export interface WriteRequest {
	sessionId: string;
	path: string;
	text: string;
	/** The version the reader saw; absent when the file is new. */
	version?: string;
	/** Says the text was read whole; only a whole document may be written. */
	whole?: boolean;
}

export interface WriteAuiRequest {
	sessionId: string;
	/** The data file whose sidecars are written. */
	path: string;
	/** The data file's own aui file name, beside it. */
	auiName: string;
	own?: { text: string; version?: string; whole?: boolean };
	folders: { path: string; text: string; version?: string; whole?: boolean }[];
}

export interface WriteAuiResult {
	own?: { version?: string };
	folders: Record<string, { version?: string }>;
	/** Says why a later aui write failed after earlier ones were written. */
	failed?: { code?: string; message: string };
}

interface RootInfo {
	fs: HostFs;
	workspaceRoot: string;
	readRoot: string;
	fileDir: string;
	workspaceRel: string;
	name: string;
	inside: boolean;
}

const slash = (path: string) => path.replace(/\\/g, '/');

const hasColonSegment = (path: string): boolean => {
	if (process.platform !== 'win32') return false;
	const slashPath = slash(path);
	const rest = /^[A-Za-z]:\//.test(slashPath) ? slashPath.slice(3) : slashPath;
	return rest.split('/').some((part) => part.includes(':'));
};

function isInsidePath(root: string, candidate: string): boolean {
	const rel = relative(root, candidate);
	return (
		rel === ''
		|| (rel !== '..'
			&& !rel.startsWith('..\\')
			&& !rel.startsWith('../')
			&& !isAbsolute(rel))
	);
}

function fsFailure(message: string, code: string): Error {
	return Object.assign(new Error(message), { code });
}

function errorCode(error: unknown): string | undefined {
	const code = (error as { code?: unknown } | undefined)?.code;
	return typeof code === 'string' ? code : undefined;
}

function errorText(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

const lastSegment = (path: string) => slash(path).split('/').pop() ?? '';

function parentDir(path: string): string {
	const slashPath = slash(path);
	return slashPath.includes('/')
		? slashPath.slice(0, slashPath.lastIndexOf('/'))
		: '';
}

function joinSlash(dir: string, name: string): string {
	return dir ? `${dir}/${name}` : name;
}

function absoluteUnder(root: string, rel: string): string | undefined {
	if (!rel) return root;
	const parts = rel.split('/');
	if (process.platform === 'win32' && parts.some((part) => part.includes(':')))
		return undefined;
	return join(root, ...parts);
}

async function rootOf(
	backend: HostBackend,
	sessionId: string,
	path: string,
	signal?: AbortSignal
): Promise<RootInfo> {
	const fs = backend.fs;
	if (!fs) throw new Error('The workspace filesystem is not available.');
	if (!backend.scopeOf)
		throw new Error('The workspace file service is not available.');
	const scope = await backend.scopeOf(sessionId, signal);
	if (!scope) throw new Error('Unknown session.');
	if (hasColonSegment(path)) throw new Error('The path has a colon segment.');
	const rootTarget = await fs.resolve(scope.workspaceRoot, { signal });
	const root = fs.processPath(rootTarget);
	const absolute = isAbsolute(path);
	const lexical = absolute ? normalize(path) : join(root, path);
	const lexicalInside =
		isInsidePath(root, lexical)
		|| (isAbsolute(scope.workspaceRoot)
			&& isInsidePath(normalize(scope.workspaceRoot), lexical));
	if (!absolute && !lexicalInside)
		throw new Error('The path leaves the workspace.');
	const target = await fs.resolve(path, { cwd: scope.workspaceRoot, signal });
	const abs = fs.processPath(target);
	const rel = relative(root, abs);
	if (lexicalInside && rel !== '' && isInsidePath(root, abs)) {
		const workspaceRel = slash(rel);
		return {
			fs,
			workspaceRoot: scope.workspaceRoot,
			readRoot: root,
			fileDir: parentDir(workspaceRel),
			workspaceRel,
			name: lastSegment(workspaceRel),
			inside: true
		};
	}
	const dir = dirname(abs);
	return {
		fs,
		workspaceRoot: scope.workspaceRoot,
		readRoot: dir,
		fileDir: '',
		workspaceRel: lastSegment(abs),
		name: lastSegment(abs),
		inside: false
	};
}

async function resolveUnder(
	root: RootInfo,
	abs: string | undefined,
	signal?: AbortSignal
): Promise<{ target: unknown; path: string; outside: boolean } | undefined> {
	if (!abs) return undefined;
	try {
		const target = await root.fs.resolve(abs, { signal });
		const path = root.fs.processPath(target);
		return { target, path, outside: !isInsidePath(root.readRoot, path) };
	} catch {
		return undefined;
	}
}

/** Reads one file by its path from the read root, or nothing when it isn't a regular file. */
async function readAt(
	root: RootInfo,
	relPath: string,
	signal?: AbortSignal
): Promise<
	{ text: string; version: string; absolutePath: string } | undefined
> {
	const rel = folderPath('', relPath);
	if (!rel) return undefined;
	try {
		const abs = absoluteUnder(root.readRoot, rel);
		const found = await resolveUnder(root, abs, signal);
		if (!found || found.outside) return undefined;
		const info = await root.fs.stat(found.target, signal);
		if (info?.type !== 'file') return undefined;
		const data = await root.fs.readBytes(found.target, signal, TEXT_LIMIT);
		const { text } = decodeUtf8Text(data, lastSegment(rel));
		return {
			text,
			version: info.version,
			absolutePath: found.path
		};
	} catch {
		return undefined;
	}
}

async function statAt(
	root: RootInfo,
	relPath: string,
	signal?: AbortSignal
): Promise<
	| {
			info?: HostFsStat;
			absolutePath: string;
			outside?: boolean;
	  }
	| undefined
> {
	const rel = folderPath('', relPath);
	if (!rel) return undefined;
	const abs = absoluteUnder(root.readRoot, rel);
	if (!abs) return undefined;
	try {
		const target = await root.fs.resolve(abs, { signal });
		const path = root.fs.processPath(target);
		if (!isInsidePath(root.readRoot, path))
			return { absolutePath: path, outside: true };
		const info = await root.fs.stat(target, signal);
		return { info, absolutePath: path };
	} catch {
		return { absolutePath: abs };
	}
}

function namesIn(root: RootInfo, signal?: AbortSignal) {
	return async (dir: string): Promise<string[] | undefined> => {
		const rel = dir === '' ? '' : folderPath('', dir);
		if (rel === undefined) return undefined;
		try {
			const abs = absoluteUnder(root.readRoot, rel);
			const found = await resolveUnder(root, abs, signal);
			if (!found || found.outside) return undefined;
			const entries = await root.fs.listDir(found.target, signal);
			return entries.map((entry) => entry.name);
		} catch {
			return undefined;
		}
	};
}

function folderReader(
	root: RootInfo,
	baseDir: string,
	signal?: AbortSignal,
	versions?: Map<string, string>
): FolderReader {
	return {
		async read(path: string) {
			const rel = folderPath(baseDir, path);
			if (!rel) return undefined;
			const found = await readAt(root, rel, signal);
			if (!found) return undefined;
			versions?.set(rel, found.version);
			return found.text;
		}
	};
}

export interface SidecarVersions {
	aui?: string;
	css?: string;
	schema?: string;
	companion?: string;
	folderAui: Record<string, string>;
}

export interface BesideResult {
	auiText?: string;
	css?: string;
	schema?: string;
	schemaPath?: string;
	schemaFiles: Record<string, string>;
	folderAui: FolderAui[];
	companion?: string;
	versions: SidecarVersions;
	whole: { aui: boolean; folderAui: Record<string, boolean> };
}

/** Reads the aui files, CSS, schema, its `$ref` files and companion beside one data file. */
function sidecarName(name: string): string {
	if (!name || name === '.' || name === '..' || /[\\/]/.test(name))
		throw new Error('Invalid sidecar name.');
	return name;
}

export async function readBesideFor(
	backend: HostBackend,
	request: BesideRequest,
	signal?: AbortSignal
): Promise<BesideResult> {
	const root = await rootOf(backend, request.sessionId, request.path, signal);
	const names = {
		aui: sidecarName(request.names.aui),
		css: sidecarName(request.names.css),
		schema: sidecarName(request.names.schema)
	};
	const versions = new Map<string, string>();
	const dataFolder = folderReader(root, root.fileDir, signal, versions);
	const [auiText, css] = await Promise.all([
		dataFolder.read(names.aui),
		dataFolder.read(names.css)
	]);
	const named = localSchemaPath(request.head ?? '');
	let schemaPath: string | undefined;
	let schema: string | undefined;
	if (named) {
		schema = await dataFolder.read(named);
		if (schema !== undefined) schemaPath = named;
	}
	if (schema === undefined) {
		schema = await dataFolder.read(names.schema);
		if (schema !== undefined) schemaPath = names.schema;
	}
	const refs = await schemaFiles(schema, async (path) => {
		if (!schemaPath) return undefined;
		return dataFolder.read(besideSchema(schemaPath, path));
	});
	const rootReader = folderReader(root, '', signal, versions);
	const folderAui = await readFolderAui(rootReader, [root.workspaceRel]);
	const folderVersions: Record<string, string> = {};
	for (const file of folderAui) {
		const version = versions.get(file.path);
		if (version) folderVersions[file.path] = version;
	}
	let companionText: string | undefined;
	let companionVersion: string | undefined;
	if (request.companion) {
		const companion = sidecarName(request.companion);
		const rel = folderPath(root.fileDir, companion);
		if (rel) {
			const found = await readAt(root, rel, signal);
			if (found) {
				companionText = found.text;
				companionVersion = found.version;
			}
		}
	}
	const ownAui = folderPath(root.fileDir, names.aui);
	const ownCss = folderPath(root.fileDir, names.css);
	const schemaRel = schemaPath
		? folderPath(root.fileDir, schemaPath)
		: undefined;
	const ownAuiExists = ownAui
		? (await statAt(root, ownAui, signal))?.info
		: undefined;
	return {
		auiText,
		css,
		schema,
		schemaPath,
		schemaFiles: refs,
		folderAui,
		companion: companionText,
		versions: {
			...(ownAui && versions.get(ownAui) ? { aui: versions.get(ownAui) } : {}),
			...(ownCss && versions.get(ownCss) ? { css: versions.get(ownCss) } : {}),
			...(schemaRel && versions.get(schemaRel)
				? { schema: versions.get(schemaRel) }
				: {}),
			...(companionVersion ? { companion: companionVersion } : {}),
			folderAui: folderVersions
		},
		whole: {
			aui: auiText !== undefined || ownAuiExists === undefined,
			folderAui: Object.fromEntries(folderAui.map((file) => [file.path, true]))
		}
	};
}

/** Resolves a path written in the data (an image, a sound, an embed) from the data's folder. */
export async function resolveBeside(
	backend: HostBackend,
	request: ResolveRequest,
	signal?: AbortSignal
): Promise<ResolvedFile> {
	const root = await rootOf(backend, request.sessionId, request.path, signal);
	if (!request.requestPath) return { kind: 'notPath' };
	const target = linkTarget(root.fileDir, request.requestPath);
	if (!target) return { kind: 'notPath' };
	if ('outside' in target) return { kind: 'outside' };
	const found = await findExisting(root, target.path, signal);
	if (found && 'outside' in found) return { kind: 'outside' };
	if (!found) {
		const abs = absoluteUnder(root.readRoot, target.path);
		if (!abs) return { kind: 'notPath' };
		return {
			kind: 'missing',
			path: root.inside ? target.path : abs,
			absolutePath: abs
		};
	}
	if (found.info?.type === 'directory')
		return {
			kind: 'folder',
			path: root.inside ? found.path : found.absolutePath,
			absolutePath: found.absolutePath
		};
	return {
		kind: 'file',
		path: root.inside ? found.path : found.absolutePath,
		absolutePath: found.absolutePath,
		version: found.version
	};
}

async function findExisting(
	root: RootInfo,
	requestPath: string,
	signal?: AbortSignal
): Promise<
	| { outside: true }
	| { path: string; absolutePath: string; version: string; info?: HostFsStat }
	| undefined
> {
	const exact = await statAt(root, requestPath, signal);
	if (exact?.outside) return { outside: true };
	if (exact?.info) {
		const rel = folderPath('', requestPath);
		if (rel !== undefined)
			return {
				path: rel,
				absolutePath: exact.absolutePath,
				version: exact.info.version,
				info: exact.info
			};
	}
	const match = await inFolder(requestPath, namesIn(root, signal));
	if (!match || 'several' in match) return undefined;
	const at = await statAt(root, match.path, signal);
	if (at?.outside) return { outside: true };
	if (!at?.info) return undefined;
	return {
		path: match.path,
		absolutePath: at.absolutePath,
		version: at.info.version,
		info: at.info
	};
}

/** Lists the files a markdown file can embed, by their paths from the document's folder. */
export async function listBeside(
	backend: HostBackend,
	request: { sessionId: string; path: string },
	signal?: AbortSignal
): Promise<string[]> {
	const root = await rootOf(backend, request.sessionId, request.path, signal);
	const names = namesIn(root, signal);
	const found: string[] = [];
	const queue: string[] = [''];
	let folders = 0;
	while (queue.length && found.length < 500 && folders < 200) {
		const below = queue.shift()!;
		folders += 1;
		const dir = below ? joinSlash(root.fileDir, below) : root.fileDir;
		const listed = await names(dir);
		for (const name of [...(listed ?? [])].sort()) {
			const path = below ? `${below}/${name}` : name;
			if (extensionOf(name)) found.push(path);
			else if (!name.startsWith('.') && name !== 'node_modules')
				queue.push(path);
		}
	}
	return found.slice(0, 500);
}

/** Resolves a link written in the document and says what is at the target. */
export async function resolveLink(
	backend: HostBackend,
	request: LinkRequest,
	signal?: AbortSignal
): Promise<ResolvedFile> {
	const root = await rootOf(backend, request.sessionId, request.path, signal);
	let target;
	try {
		target = await linkInFolder(root.fileDir, request.href, (path) =>
			inFolder(path, namesIn(root, signal))
		);
	} catch {
		return { kind: 'notPath' };
	}
	if (!target) return { kind: 'notPath' };
	if ('outside' in target) return { kind: 'outside' };
	if ('several' in target) return { kind: 'several', paths: target.several };
	if (target.path === '') {
		const abs = root.readRoot;
		return {
			kind: 'folder',
			path: root.inside ? '' : abs,
			absolutePath: abs,
			...('fragment' in target
				&& target.fragment !== undefined && { fragment: target.fragment })
		};
	}
	const at = await statAt(root, target.path, signal);
	if (at?.outside) return { kind: 'outside' };
	const abs = at?.absolutePath ?? absoluteUnder(root.readRoot, target.path);
	if (!abs) return { kind: 'notPath' };
	const pathShown = root.inside ? target.path : abs;
	if (!at?.info) {
		return {
			kind: 'missing',
			path: pathShown,
			absolutePath: abs,
			...('fragment' in target
				&& target.fragment !== undefined && { fragment: target.fragment })
		};
	}
	if (at.info.type === 'directory')
		return {
			kind: 'folder',
			path: pathShown,
			absolutePath: abs,
			...('fragment' in target
				&& target.fragment !== undefined && { fragment: target.fragment })
		};
	if (at.info.type !== 'file') return { kind: 'notPath' };
	return {
		kind: 'file',
		path: pathShown,
		absolutePath: abs,
		version: at.info.version,
		...('fragment' in target
			&& target.fragment !== undefined && { fragment: target.fragment })
	};
}

/** Writes a text file only when it still holds `version`, or when absent for a new one. */
export async function writeFile(
	backend: HostBackend,
	request: WriteRequest,
	signal?: AbortSignal
): Promise<{ version?: string }> {
	if (request.whole === false)
		throw new Error('The file was not read whole; reopen it before editing.');
	const root = await rootOf(backend, request.sessionId, request.path, signal);
	const target = await root.fs.resolve(request.path, {
		cwd: root.workspaceRoot,
		signal
	});
	if (!isInsidePath(root.readRoot, root.fs.processPath(target)))
		throw new Error('The path resolves outside the workspace.');
	return {
		version: await writeGuarded(
			root,
			backend,
			request.sessionId,
			target,
			request.text,
			request.version,
			signal
		)
	};
}

async function writeGuarded(
	root: RootInfo,
	backend: HostBackend,
	sessionId: string,
	target: unknown,
	text: string,
	version: string | undefined,
	signal?: AbortSignal
): Promise<string | undefined> {
	const fs = root.fs;
	const writeText = fs.writeText;
	if (!writeText)
		throw new Error('Writing files is not available in this Harness.');
	const expected =
		version === undefined
			? { kind: 'createIfAbsent' }
			: { kind: 'replaceIfVersion', version };
	const policy = backend.sandboxPolicyFor?.(sessionId);
	const content = await withBom(fs, target, text, signal);
	const writeOnce = () =>
		writeText.call(fs, target, content, expected, signal, policy);
	let outcome: { version?: string } | undefined;
	try {
		outcome = await writeOnce();
	} catch (error) {
		if (!isReplaceBusy(error)) throw error;
		await new Promise((resolve) => setTimeout(resolve, 50));
		signal?.throwIfAborted();
		try {
			outcome = await writeOnce();
		} catch (retryError) {
			if (!isReplaceBusy(retryError)) throw retryError;
			throw fsFailure(
				'The file could not be replaced because another program was using it. Try again.',
				'FS_REPLACE_BUSY'
			);
		}
	}
	return outcome?.version;
}

function isReplaceBusy(error: unknown): boolean {
	const value = error as
		{ code?: unknown; errno?: unknown; message?: unknown } | undefined;
	const code = typeof value?.code === 'string' ? value.code : '';
	const errno =
		typeof value?.errno === 'number' || typeof value?.errno === 'string'
			? String(value.errno)
			: '';
	let message = '';
	if (error instanceof Error) message = error.message;
	else if (typeof value?.message === 'string') message = value.message;
	const text = `${code} ${errno} ${message}`;
	return /(?:Win32\s*)?1175\b|ReplaceFileW|ERROR_UNABLE_TO_MOVE_REPLACEMENT/i.test(
		text
	);
}

async function withBom(
	fs: HostFs,
	target: unknown,
	text: string,
	signal?: AbortSignal
): Promise<string> {
	if (!fs.readByteRange) return text;
	try {
		const head = await fs.readByteRange(
			target,
			{ offset: 0, length: 3 },
			signal
		);
		if (
			head.length === 3
			&& head[0] === 0xef
			&& head[1] === 0xbb
			&& head[2] === 0xbf
		)
			return `\ufeff${text}`;
	} catch {
		// A new file has no mark to keep.
	}
	return text;
}

/**
 * Writes the view edits' new aui text beside the data file and in the folder aui files they came
 * from. Each write names the version the reader saw: a file changed since then is left untouched.
 */
async function auiTarget(
	root: RootInfo,
	rel: string,
	invalid: string,
	signal?: AbortSignal
): Promise<unknown> {
	const abs = absoluteUnder(root.readRoot, rel);
	if (!abs) throw new Error(invalid);
	const target = await root.fs.resolve(abs, { signal });
	if (!isInsidePath(root.readRoot, root.fs.processPath(target)))
		throw new Error('The aui file resolves outside the workspace.');
	return target;
}

export async function writeAui(
	backend: HostBackend,
	request: WriteAuiRequest,
	signal?: AbortSignal
): Promise<WriteAuiResult> {
	if (request.own?.whole === false)
		throw new Error(
			'The aui file was not read whole; reopen it before saving.'
		);
	if (request.folders.some((folder) => folder.whole === false))
		throw new Error('An aui file was not read whole; reopen it before saving.');
	const root = await rootOf(backend, request.sessionId, request.path, signal);
	const writes: {
		kind: 'own' | 'folder';
		path: string;
		target: unknown;
		text: string;
		version?: string;
	}[] = [];
	if (request.own) {
		const rel = folderPath(root.fileDir, sidecarName(request.auiName));
		if (!rel) throw new Error('Invalid aui file name.');
		const target = await auiTarget(root, rel, 'Invalid aui file name.', signal);
		writes.push({
			kind: 'own',
			path: rel,
			target,
			text: request.own.text,
			version: request.own.version
		});
	}
	for (const folder of request.folders) {
		const rel = folderPath('', folder.path);
		if (!rel) throw new Error('Invalid aui file path.');
		const target = await auiTarget(root, rel, 'Invalid aui file path.', signal);
		writes.push({
			kind: 'folder',
			path: folder.path,
			target,
			text: folder.text,
			version: folder.version
		});
	}
	for (const write of writes) {
		const info = await root.fs.stat(write.target, signal);
		if (write.version === undefined) {
			if (info !== undefined)
				throw fsFailure(
					'A file already exists where a new aui file was to be made.',
					'FS_NOT_OBSERVED'
				);
		} else if (info?.type !== 'file' || info.version !== write.version) {
			throw fsFailure(
				'The file changed on disk since it was read.',
				'FS_STALE_VERSION'
			);
		}
	}
	const result: WriteAuiResult = { folders: {} };
	for (const write of writes) {
		try {
			const version = await writeGuarded(
				root,
				backend,
				request.sessionId,
				write.target,
				write.text,
				write.version,
				signal
			);
			if (write.kind === 'own') result.own = { version };
			else result.folders[write.path] = { version };
		} catch (error) {
			result.failed = {
				...(errorCode(error) !== undefined && { code: errorCode(error) }),
				message: errorText(error)
			};
			break;
		}
	}
	return result;
}
