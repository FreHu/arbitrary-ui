// Host half: serves the viewer's file requests over an owner-only Connection RPC channel.
import { readFile } from 'node:fs/promises';
import {
	listBeside,
	readBesideFor,
	resolveBeside,
	resolveLink,
	writeAui,
	writeFile,
	type HostBackend,
	type HostFs,
	type BesideRequest,
	resolveLinks,
	type LinkRequest,
	type ResolveRequest,
	type WriteAuiRequest,
	type WriteRequest
} from './host-files';

const CHANNEL = '/arbitrary-ui';

interface RpcFailure {
	code: string;
	message: string;
	details: Record<string, never>;
}

type RpcAnswer =
	| { ok: true; value: unknown }
	| { ok: false; error: RpcFailure };

interface HostScope {
	connection: {
		rpc: {
			handle(
				channel: string,
				handler: (
					method: string,
					payload: unknown,
					signal: AbortSignal,
					peer: { principal?: { kind?: string } } | undefined
				) => Promise<RpcAnswer>
			): () => Promise<void>;
		};
	};
	get(name: string): unknown;
}

interface HostContext {
	connection: HostScope['connection'];
	get(name: string): unknown;
}

const fail = (code: string, message: string): RpcAnswer => ({
	ok: false,
	error: { code, message, details: {} }
});

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function stringField(
	payload: Record<string, unknown>,
	name: string,
	required = true
): string {
	const value = payload[name];
	if (typeof value === 'string' && (value !== '' || !required)) return value;
	if (!required && value === undefined) return '';
	throw new Error(`Missing or invalid ${name}.`);
}

function requestOf(payload: unknown): Record<string, unknown> {
	if (payload === null || typeof payload !== 'object' || Array.isArray(payload))
		throw new Error('Invalid request.');
	return payload as Record<string, unknown>;
}

function textField(payload: Record<string, unknown>, name: string): string {
	const value = payload[name];
	if (typeof value !== 'string') throw new Error(`Missing or invalid ${name}.`);
	return value;
}

function optionalField<T>(
	payload: Record<string, unknown>,
	name: string,
	read: (value: unknown) => T | undefined
): T | undefined {
	const value = payload[name];
	if (value === undefined || value === null) return undefined;
	const parsed = read(value);
	if (parsed === undefined) throw new Error(`Invalid ${name}.`);
	return parsed;
}

const optionalString = (payload: Record<string, unknown>, name: string) =>
	optionalField(payload, name, (value) =>
		typeof value === 'string' ? value : undefined
	);

const optionalBoolean = (payload: Record<string, unknown>, name: string) =>
	optionalField(payload, name, (value) =>
		typeof value === 'boolean' ? value : undefined
	);

function backendOf(scope: HostScope): HostBackend {
	const fs = scope.get('fs') as HostFs | undefined;
	const workspaceFiles = scope.get('workspaceFiles') as
		| {
				scopeOf?: (
					sessionId: string,
					signal?: AbortSignal
				) => Promise<{ sessionId: string; workspaceRoot: string } | undefined>;
		  }
		| undefined;
	const sandboxPolicy = scope.get('sandboxPolicy') as
		| {
				resolve?: (request?: { session?: unknown }) => unknown;
		  }
		| undefined;
	const sessions = scope.get('sessions') as
		| { get?: (sessionId: string) => unknown }
		| undefined;
	return {
		fs,
		scopeOf:
			typeof workspaceFiles?.scopeOf === 'function'
				? (sessionId, signal) => workspaceFiles.scopeOf!(sessionId, signal)
				: undefined,
		sandboxPolicyFor: (sessionId) => {
			const live = sessions?.get?.(sessionId);
			if (live === undefined)
				throw new Error(
					'This conversation is not running. Resume it before saving changes.'
				);
			return sandboxPolicy?.resolve?.({ session: live });
		}
	};
}

/** Reads the code an exported page holds from the package, which its build puts beside this file. */
async function readRuntime(): Promise<{ js: string; css: string }> {
	const read = (name: string) =>
		// eslint-disable-next-line local/decoded-text -- the build's own file, UTF-8
		readFile(new URL(`./export/${name}`, import.meta.url), 'utf8');
	const [js, css] = await Promise.all([
		read('runtime.js'),
		read('runtime.css')
	]);
	return { js, css };
}

async function dispatch(
	backend: HostBackend,
	method: string,
	payload: unknown,
	signal: AbortSignal
): Promise<unknown> {
	const body = requestOf(payload);
	switch (method) {
		case 'beside': {
			const names = requestOf(body.names);
			const companion = stringField(body, 'companion', false);
			const request: BesideRequest = {
				sessionId: stringField(body, 'sessionId'),
				path: stringField(body, 'path'),
				head: stringField(body, 'head', false),
				names: {
					aui: stringField(names, 'aui'),
					css: stringField(names, 'css'),
					schema: stringField(names, 'schema')
				},
				...(companion ? { companion } : {})
			};
			return readBesideFor(backend, request, signal);
		}
		case 'resolve': {
			const request: ResolveRequest = {
				sessionId: stringField(body, 'sessionId'),
				path: stringField(body, 'path'),
				requestPath: stringField(body, 'requestPath')
			};
			return resolveBeside(backend, request, signal);
		}
		case 'runtime':
			return readRuntime();
		case 'filesBeside': {
			const every = optionalBoolean(body, 'every');
			return listBeside(
				backend,
				{
					sessionId: stringField(body, 'sessionId'),
					path: stringField(body, 'path'),
					...(every !== undefined && { every })
				},
				signal
			);
		}
		case 'link': {
			const request: LinkRequest = {
				sessionId: stringField(body, 'sessionId'),
				path: stringField(body, 'path'),
				href: stringField(body, 'href')
			};
			return resolveLink(backend, request, signal);
		}
		case 'links':
			return resolveLinks(
				backend,
				{
					sessionId: stringField(body, 'sessionId'),
					path: stringField(body, 'path'),
					hrefs: (Array.isArray(body.hrefs) ? body.hrefs : []).map(String)
				},
				signal
			);
		case 'write': {
			const version = optionalString(body, 'version');
			const whole = optionalBoolean(body, 'whole');
			const request: WriteRequest = {
				sessionId: stringField(body, 'sessionId'),
				path: stringField(body, 'path'),
				text: textField(body, 'text'),
				...(version !== undefined && { version }),
				...(whole !== undefined && { whole })
			};
			return writeFile(backend, request, signal);
		}
		case 'writeAui': {
			const own = body.own === undefined ? undefined : requestOf(body.own);
			const ownVersion =
				own === undefined ? undefined : optionalString(own, 'version');
			const ownWhole =
				own === undefined ? undefined : optionalBoolean(own, 'whole');
			const folders = Array.isArray(body.folders) ? body.folders : [];
			const request: WriteAuiRequest = {
				sessionId: stringField(body, 'sessionId'),
				path: stringField(body, 'path'),
				auiName: stringField(body, 'auiName'),
				...(own !== undefined && {
					own: {
						text: textField(own, 'text'),
						...(ownVersion !== undefined && {
							version: ownVersion
						}),
						...(ownWhole !== undefined && { whole: ownWhole })
					}
				}),
				folders: folders.map((entry) => {
					const folder = requestOf(entry);
					const version = optionalString(folder, 'version');
					const whole = optionalBoolean(folder, 'whole');
					return {
						path: stringField(folder, 'path'),
						text: textField(folder, 'text'),
						...(version !== undefined && { version }),
						...(whole !== undefined && { whole })
					};
				})
			};
			return writeAui(backend, request, signal);
		}
		default:
			throw new Error(`Unknown method ${method}.`);
	}
}

export const inject = [
	'connection',
	'webServer',
	'fs',
	'workspaceFiles',
	'sandboxPolicy',
	'sessions'
];

export function apply(ctx: HostContext) {
	ctx.connection.rpc.handle(CHANNEL, async (method, payload, signal, peer) => {
		if (peer?.principal?.kind !== 'owner')
			return fail(
				'arbitrary-ui/forbidden',
				'Arbitrary UI requests require owner access.'
			);
		try {
			const value = await dispatch(backendOf(ctx), method, payload, signal);
			return { ok: true, value: value ?? null };
		} catch (error) {
			const code = (error as { code?: unknown } | undefined)?.code;
			if (code === 'FS_STALE_VERSION' || code === 'FS_NOT_OBSERVED')
				return fail(
					'arbitrary-ui/stale',
					'The file changed on disk since it was read.'
				);
			return fail('arbitrary-ui/failed', messageOf(error));
		}
	});
}
