// Loads one file and what lies beside it, through DeepSeek Harness's workspace file Remote.
import {
	auiFilesUsed,
	companionName,
	documentOptions,
	isInvalidAui,
	sidecarNames,
	type AuiFilesUsedResult,
	type AuiOptions,
	type AuiSources,
	type FolderAui,
	type FileProblem
} from './sidecars';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import { docShown } from '../../vscode/src/webview/message-shown';
import type { DocMessage } from '../../vscode/src/protocol';
import { isBinaryFile, isBinaryName } from './file-types';
import type { DshContext, RemoteResult, WorkspaceFileBytes } from './types';
import { decodeUtf8Text, TEXT_LIMIT } from './text';
import type { BesideResult, SidecarVersions } from './host-files';

const FILE_PREFIX = 'dsh-resource://file/session/';

export { TEXT_LIMIT } from './text';

export interface FileRef {
	sessionId: string;
	path: string;
}

export interface Sidecars {
	options: AuiOptions;
	schemaOptions?: AuiOptions;
	schema?: string;
	schemaFiles?: Record<string, string>;
	schemaPath?: string;
	auiText?: string;
	auiFiles: AuiFilesUsedResult;
	css: string;
	problems: FileProblem[];
	auiInvalid: boolean;
	sources: AuiSources;
	folderAui: FolderAui[];
	companion?: string;
	versions: SidecarVersions;
	whole: { aui: boolean; folderAui: Record<string, boolean> };
}

export type { SidecarVersions } from './host-files';

export interface LoadedDocument {
	sessionId: string;
	path: string;
	name: string;
	version: string;
	kind: 'text' | 'bytes';
	/** Holds the complete file: only a document read whole may be written. */
	whole: boolean;
	text: string;
	data?: Uint8Array<ArrayBuffer>;
	value?: unknown;
	fileOptions?: AuiOptions;
	part?: DocumentPart;
	sidecars: Sidecars;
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
	if (error?.code === 'workspace-file/too-large')
		return new Error(
			`${fileNameOfPath(path)} is too large to preview: the Host's complete-file limit is 32 MiB.`
		);
	return readFailure(result, path);
}

const tooLarge = (path: string) =>
	new Error(
		`${fileNameOfPath(path)} is too large to preview: the Host's complete-file limit is 32 MiB.`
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

function sidecarsOf(name: string, beside: BesideResult): Sidecars {
	return refreshSidecars(name, {
		options: {},
		auiFiles: [],
		css: beside.css ?? '',
		problems: [],
		auiInvalid: false,
		sources: {},
		folderAui: beside.folderAui,
		versions: beside.versions,
		whole: beside.whole,
		...(beside.companion !== undefined && { companion: beside.companion }),
		...(beside.schema !== undefined && { schema: beside.schema }),
		schemaFiles: beside.schemaFiles,
		...(beside.schemaPath !== undefined && {
			schemaPath: beside.schemaPath
		}),
		...(beside.auiText !== undefined && { auiText: beside.auiText })
	});
}

/** Reads the options again after the aui files beside the data change. */
export function refreshSidecars(name: string, sidecars: Sidecars): Sidecars {
	const options = documentOptions({
		aui: sidecars.auiText,
		folders: sidecars.folderAui,
		schema: sidecars.schema,
		schemaFiles: sidecars.schemaFiles,
		names: { data: name, schema: sidecars.schemaPath },
		language: languageNow()
	});
	return {
		...sidecars,
		options: options.auiOptions,
		schemaOptions: options.schemaOptions,
		auiFiles: auiFilesUsed(options.sources),
		problems: options.problems,
		auiInvalid: isInvalidAui(sidecars.auiText),
		sources: options.sources
	};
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
	const names = sidecarNames(name);
	const companion = companionName(name);
	const readBeside = (head: string) =>
		callHost<BesideResult>(
			ctx,
			'beside',
			{
				sessionId,
				path,
				head,
				names,
				...(companion !== undefined && { companion })
			},
			signal
		);
	let body:
		| { text: string; version: string; bom: boolean }
		| { data: Uint8Array<ArrayBuffer>; version: string };
	let beside: BesideResult;
	if (isBinaryName(name)) {
		[body, beside] = await Promise.all([
			readWholeBytes(ctx, sessionId, path, signal),
			readBeside('')
		]);
	} else {
		const read = await readWholeBytes(ctx, sessionId, path, signal);
		// The bytes say what it is, not the name: a workbook may be called `export.csv`.
		binary = isBinaryFile(name, read.data);
		if (binary) body = read;
		else {
			const { text, bom } = decodeUtf8Text(read.data, name);
			body = { text, bom, version: read.version };
		}
		beside = await readBeside('text' in body ? body.text.slice(0, 4096) : '');
	}
	const sidecars = sidecarsOf(name, beside);
	const message: DocMessage = {
		type: 'doc',
		text: binary
			? (body as { data: Uint8Array<ArrayBuffer> }).data
			: (body as { text: string }).text,
		name,
		modified: 0,
		...(beside.companion !== undefined && {
			companion: beside.companion
		}),
		theme: '',
		language: languageNow(),
		savesView: false,
		webMediaSites: [],
		state: { kind: 'follow', uri: path }
	};
	const shown = await docShown(message, options.whole);
	if (!shown.doc) {
		const reply = shown.replies.find((r) => r.type === 'unreadable');
		const why =
			reply && 'file' in reply && typeof reply.file === 'object'
				? (reply.file as { error?: string }).error
				: undefined;
		throw new Error(why || `Could not read ${name}`);
	}
	const decoded = shown.doc;
	if (binary)
		return {
			sessionId,
			path,
			name,
			version: (body as { version: string }).version,
			kind: 'bytes',
			whole: true,
			text: '',
			data: (body as { data: Uint8Array<ArrayBuffer> }).data,
			value: decoded.value,
			fileOptions: decoded.fileOptions,
			part: decoded.part,
			sidecars
		};
	return {
		sessionId,
		path,
		name,
		version: (body as { version: string }).version,
		kind: 'text',
		whole: true,
		text: (body as { text: string }).text,
		value: decoded.value,
		fileOptions: decoded.fileOptions,
		part: decoded.part,
		sidecars
	};
}
