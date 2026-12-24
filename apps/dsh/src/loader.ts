// Loads one file and what lies beside it, through DeepSeek Harness's workspace file Remote.
import {
	companionName,
	FOLDER_AUI,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	schemasNamed,
	SCHEMA_WITHIN
} from '@arbitrary-ui/core/input/named-schema';
import { folderOf } from '@arbitrary-ui/core/input/folder-path';
import { OverReadLimit } from '@arbitrary-ui/core/input/unreadable';
import { besideSchema } from '@arbitrary-ui/core/infer/schema/schema-refs';
import type {
	AuiSources,
	FileProblem
} from '@arbitrary-ui/core/input/sidecar-options';
import {
	besideShown,
	docShown,
	type ShownDoc
} from '@arbitrary-ui/viewer/preview-page/doc-shown';
import { isBinaryFile, isBinaryName } from './file-types';
import type { DshContext, RemoteResult, WorkspaceFileBytes } from './types';
import { decodeUtf8Text, TEXT_LIMIT } from './text';
import type { BesideResult } from './host-files';
import type { ResolvedFile } from './resolved';

const FILE_PREFIX = 'dsh-resource://file/session/';

export { TEXT_LIMIT } from './text';

export interface FileRef {
	sessionId: string;
	path: string;
}

export interface LoadedDocument {
	sessionId: string;
	path: string;
	name: string;
	version: string;
	kind: 'text' | 'bytes';
	/** Holds the complete file: only a document read whole may be written. */
	whole: boolean;
	/**
	 * Holds the text file's exact text, which changes are written into. A file read as bytes holds the
	 * text they say, if they say no document.
	 */
	text: string;
	data?: Uint8Array<ArrayBuffer>;
	/** Holds the files beside the data as the Host read them, with what this tab wrote into them. */
	sidecars: BesideResult;
	/** Holds what the viewer shows of the file and of those, and what they say wrong (docShown). */
	shown: { doc: ShownDoc; problems: FileProblem[]; sources: AuiSources };
}

/** The Session and workspace path a `dsh-resource://file/session/…` address names. */
export function fileOf(address: unknown): FileRef | undefined {
	if (typeof address !== 'string' || !address.startsWith(FILE_PREFIX))
		return undefined;
	const rest = address.slice(FILE_PREFIX.length).replace(/[?#].*$/, '');
	const slash = rest.indexOf('/');
	if (slash <= 0) return undefined;
	try {
		const sessionId = decodeURIComponent(rest.slice(0, slash));
		const path = rest
			.slice(slash + 1)
			.split('/')
			.map(decodeURIComponent)
			.join('/');
		return sessionId && path ? { sessionId, path } : undefined;
	} catch {
		return undefined;
	}
}

/**
 * The address of one file. `path` may be absolute or relative to the Session's workspace root;
 * the Host resolves it either way.
 */
export function fileAddress(sessionId: string, path: string): string {
	const segments = slashPath(String(path))
		.split('/')
		.map(encodeURIComponent)
		.join('/');
	return `${FILE_PREFIX}${encodeURIComponent(sessionId)}/${segments}`;
}

/** Decoded last address segment: the file name. */
export function fileNameOf(address: unknown): string {
	if (typeof address !== 'string') return '';
	const name = address.slice(address.lastIndexOf('/') + 1);
	try {
		return decodeURIComponent(name);
	} catch {
		return name;
	}
}

/** Last segment of a filesystem path, with either separator. */
export function fileNameOfPath(path: string | undefined): string {
	const name = slashPath(String(path ?? ''));
	return name.slice(name.lastIndexOf('/') + 1);
}

/** One spelling for joins: sidecar and label names are always written with `/`. */
export function slashPath(path: string): string {
	return String(path).replace(/\\/g, '/');
}

export function languageNow(): string {
	return document.documentElement.lang || navigator.language || 'en';
}

/**
 * The value of one Remote answer. The generated client wraps a success and a failure in
 * `{ ok, value }` / `{ ok: false, error }`; a direct payload is passed through.
 */
export function remoteValue<T>(result: unknown): T | undefined {
	if (result === null || result === undefined) return undefined;
	const wrapped = result as RemoteResult<T>;
	if (wrapped.ok === false) return undefined;
	return wrapped.ok === true ? wrapped.value : (result as T);
}

function readFailure(result: RemoteResult<unknown> | unknown, path: string) {
	const message = (result as RemoteResult<unknown>)?.error?.message;
	return new Error(
		typeof message === 'string' && message !== ''
			? message
			: `Could not read ${fileNameOfPath(path)}`
	);
}

function readBytesFailure(result: unknown, path: string): Error {
	const error = (
		result as { error?: { code?: string; message?: string } } | undefined
	)?.error;
	return error?.code === 'workspace-file/too-large'
		? tooLarge(path)
		: readFailure(result, path);
}

const tooLarge = (path: string) =>
	new OverReadLimit(
		`${fileNameOfPath(path)} is too large to preview: the Host's complete-file limit is 32 MiB.`,
		'32 MiB'
	);

async function readCompleteBytes(
	ctx: DshContext,
	sessionId: string,
	path: string,
	signal: AbortSignal
): Promise<WorkspaceFileBytes> {
	const result = await ctx.remote.workspaceFiles.readBytes(
		sessionId,
		path,
		{},
		signal
	);
	const value = remoteValue<WorkspaceFileBytes>(result);
	if (value === undefined) throw readBytesFailure(result, path);
	if (value.eof === false || value.data.byteLength > TEXT_LIMIT)
		throw tooLarge(path);
	return value;
}

/** A whole text file, read as its exact bytes and decoded here as strict UTF-8. */
export async function readWholeText(
	ctx: DshContext,
	sessionId: string,
	path: string,
	signal: AbortSignal
): Promise<{ text: string; version: string; bom: boolean }> {
	const value = await readCompleteBytes(ctx, sessionId, path, signal);
	const decoded = decodeUtf8Text(value.data, fileNameOfPath(path));
	return { text: decoded.text, version: value.version, bom: decoded.bom };
}

/** A whole binary file: the Remote refuses files above its complete-file cap. */
export async function readWholeBytes(
	ctx: DshContext,
	sessionId: string,
	path: string,
	signal: AbortSignal
): Promise<{ data: Uint8Array<ArrayBuffer>; version: string }> {
	const value = await readCompleteBytes(ctx, sessionId, path, signal);
	return { data: value.data, version: value.version };
}

const RPC_CHANNEL = '/arbitrary-ui';

export class HostError extends Error {
	readonly code: string | undefined;
	constructor(message: string, code?: string) {
		super(message);
		this.name = 'HostError';
		this.code = code;
	}
}

/** Calls one method of this plugin's Host half, which requires owner access. */
export async function callHost<T>(
	ctx: DshContext,
	method: string,
	payload: unknown,
	signal?: AbortSignal
): Promise<T> {
	const connection = ctx.get('connection') as
		| {
				rpc?: {
					call?: (
						channel: string,
						endpoint: string,
						payload: unknown,
						signal?: AbortSignal
					) => Promise<RemoteResult<unknown>>;
				};
		  }
		| undefined;
	if (typeof connection?.rpc?.call !== 'function')
		throw new Error('DeepSeek Harness connection is not available.');
	const result = await connection.rpc.call(
		RPC_CHANNEL,
		method,
		payload,
		signal
	);
	const value = remoteValue<T>(result);
	if (value !== undefined) return value;
	const error = (
		result as { error?: { message?: string; code?: string } } | undefined
	)?.error;
	throw new HostError(
		typeof error?.message === 'string' && error.message !== ''
			? error.message
			: `Request ${method} failed.`,
		error?.code
	);
}

/** Reads a file the document at `file` names by its path; undefined where there is none. Throws where it can't be read. */
export async function readNamedFile(
	ctx: DshContext,
	file: FileRef,
	requestPath: string,
	signal?: AbortSignal
): Promise<Blob | undefined> {
	const { sessionId, path } = file;
	const resolved = await callHost<ResolvedFile>(
		ctx,
		'resolve',
		{ sessionId, path, requestPath },
		signal
	);
	if (resolved.kind !== 'file') return undefined;
	const { data } = await readWholeBytes(
		ctx,
		sessionId,
		resolved.absolutePath,
		signal ?? new AbortController().signal
	);
	return new Blob([data]);
}

/** Lists the files at and below the folder of `file`; `every` lists more of them, for an export. */
export const listFiles = (
	ctx: DshContext,
	{ sessionId, path }: FileRef,
	o: { every?: boolean },
	signal?: AbortSignal
): Promise<string[]> =>
	callHost<string[]>(ctx, 'filesBeside', { sessionId, path, ...o }, signal);

/** Takes the files beside the data as they are now, after this tab wrote into one. */
export function withSidecars(
	loaded: LoadedDocument,
	sidecars: BesideResult
): LoadedDocument {
	const beside = besideShown(loaded.name, sidecars, languageNow());
	return {
		...loaded,
		sidecars,
		shown: { ...beside, doc: { ...loaded.shown.doc, ...beside.doc } }
	};
}

/** Holds how much of a text the Host gets, for the schema it names. */
const HEAD = SCHEMA_WITHIN;

/** Reads the files beside the data file at `path`, whose text starts with `head`. */
export function readBeside(
	ctx: DshContext,
	sessionId: string,
	path: string,
	head: string,
	signal?: AbortSignal
): Promise<BesideResult> {
	const name = fileNameOfPath(path);
	const companion = companionName(name);
	return callHost<BesideResult>(
		ctx,
		'beside',
		{
			sessionId,
			path,
			head: head.slice(0, HEAD),
			names: sidecarNames(name),
			...(companion !== undefined && { companion })
		},
		signal
	);
}

/** Lists the files beside `file` that say how it shows, there or not, by path as its own is written. */
export function besidePaths(file: LoadedDocument): string[] {
	const names = sidecarNames(file.name);
	const { first, last } = schemasNamed({
		name: file.name,
		text: file.text,
		auiText: file.sidecars.auiText,
		folderAuiText: file.sidecars.folderAui[0]?.text
	});
	const named = [...first, last].flatMap((s) => s?.path ?? []);
	const companion = companionName(file.name);
	const { schemaPath, schemaFiles } = file.sidecars;
	const dir = folderOf(slashPath(file.path));
	return [
		...new Set([
			names.aui,
			names.css,
			names.schema,
			FOLDER_AUI,
			...(companion !== undefined ? [companion] : []),
			...named,
			...(schemaPath
				? Object.keys(schemaFiles).map((p) => besideSchema(schemaPath, p))
				: [])
		])
	].map((p) => (dir ? `${dir}/${p}` : p));
}

/**
 * Opens one file and the files beside it. Text files come whole as their text; binary types
 * come as bytes, for the repository's decoder.
 */
export async function loadDocument(
	ctx: DshContext,
	sessionId: string,
	path: string,
	signal: AbortSignal,
	options: { whole?: boolean } = {}
): Promise<LoadedDocument> {
	const name = fileNameOfPath(path);
	let binary = isBinaryName(name);
	let text = '';
	let body: { data: Uint8Array<ArrayBuffer>; version: string };
	let beside: BesideResult;
	if (binary) {
		[body, beside] = await Promise.all([
			readWholeBytes(ctx, sessionId, path, signal),
			readBeside(ctx, sessionId, path, '', signal)
		]);
	} else {
		body = await readWholeBytes(ctx, sessionId, path, signal);
		// The bytes say what it is, not the name: a workbook may be called `export.csv`.
		binary = isBinaryFile(name, body.data);
		if (!binary) text = decodeUtf8Text(body.data, name).text;
		beside = await readBeside(ctx, sessionId, path, text, signal);
	}
	const shown = await docShown(
		{ name, text: binary ? body.data : text },
		beside,
		languageNow(),
		options.whole
	);
	if (!shown.doc)
		throw new Error(shown.unreadable.error || `Could not read ${name}`);
	return {
		sessionId,
		path,
		name,
		version: body.version,
		kind: binary ? 'bytes' : 'text',
		whole: true,
		text: binary ? shown.doc.text : text,
		...(binary && { data: body.data }),
		sidecars: beside,
		shown
	};
}
