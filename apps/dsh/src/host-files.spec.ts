import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
	listBeside,
	readBesideFor,
	resolveBeside,
	resolveLink,
	writeAui,
	writeFile,
	type HostBackend,
	type HostFs,
	type HostFsStat
} from './host-files';
import { apply } from './host';
import {
	dirEntries,
	removeTempDirs,
	statOfPath,
	tempDir,
	versionOf,
	writeUnder as write
} from './host-testing';

afterEach(removeTempDirs);

/** Finds the path with the exact spelling on disk, or undefined (a case-sensitive filesystem). */
function exactPath(path: string): string | undefined {
	const absolute = resolve(path);
	const drive = /^[A-Za-z]:[\\/]/.exec(absolute);
	const root = drive ? drive[0] : '/';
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

function backend(root: string): HostBackend {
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

const AUI_NAMES = {
	aui: 'orders.aui.json',
	css: 'orders.css',
	schema: 'orders.schema.json'
};

function setupOrders(
	root: string,
	folderAui = '{ "$": { "heading": "Shop" } }'
) {
	write(root, 'docs/orders.csv', 'a\n1\n');
	write(root, 'docs/orders.aui.json', '{}');
	write(root, 'docs/aui.json', folderAui);
	return backend(root);
}

function readOrders(api: HostBackend) {
	return readBesideFor(api, {
		sessionId: 'session-1',
		path: 'docs/orders.csv',
		head: 'a\n1\n',
		names: AUI_NAMES
	});
}

function writeOrdersView(
	api: HostBackend,
	read: Awaited<ReturnType<typeof readBesideFor>>,
	options: {
		ownText?: string;
		folderText?: string;
		folderVersion?: string;
	} = {}
) {
	const {
		ownText = '{"amount":{"format":"money"}}',
		folderText = '{ "$": { "heading": "Mine" } }',
		folderVersion = read.versions.folderAui['docs/aui.json']
	} = options;
	return writeAui(api, {
		sessionId: 'session-1',
		path: 'docs/orders.csv',
		auiName: 'orders.aui.json',
		own: { text: ownText, version: read.versions.aui },
		folders: [
			{
				path: 'docs/aui.json',
				text: folderText,
				version: folderVersion
			}
		]
	});
}

describe('the files beside a DSH document', () => {
	it('reads aui files, CSS, schema and its refs, the folder aui file and a companion', async () => {
		const root = tempDir();
		write(
			root,
			'shop/orders.json',
			'{\n  "$schema": "./orders.schema.json",\n  "items": []\n}\n'
		);
		write(root, 'shop/orders.aui.json', '{ "amount": { "label": "Total" } }');
		write(root, 'shop/orders.css', '.au-td { color: red; }');
		write(root, 'shop/aui.json', '{ "$": { "heading": "Shop" } }');
		write(
			root,
			'shop/orders.schema.json',
			'{"type":"object","$ref":"../shared/defs.json#/$defs/order"}'
		);
		write(root, 'shared/defs.json', '{"$defs":{"order":{"type":"object"}}}');
		write(root, 'songs/song.mp3', 'not really audio');
		write(root, 'songs/song.lrc', '[00:00] Hello');

		const data = await readBesideFor(backend(root), {
			sessionId: 'session-1',
			path: 'shop/orders.json',
			head: readFileSync(join(root, 'shop/orders.json'), 'utf8'),
			names: {
				aui: 'orders.aui.json',
				css: 'orders.css',
				schema: 'orders.schema.json'
			}
		});
		expect(data.auiText).toContain('Total');
		expect(data.css).toContain('color: red');
		expect(data.schema).toContain('defs.json');
		expect(data.schemaPath).toBe('orders.schema.json');
		expect(Object.values(data.schemaFiles).join('')).toContain('order');
		expect(data.folderAui.map((f) => f.path)).toEqual(['shop/aui.json']);
		expect(data.versions.aui).toBeTruthy();
		expect(data.versions.css).toBeTruthy();
		expect(data.versions.folderAui['shop/aui.json']).toBeTruthy();

		const song = await readBesideFor(backend(root), {
			sessionId: 'session-1',
			path: 'songs/song.mp3',
			head: '',
			names: {
				aui: 'song.aui.json',
				css: 'song.css',
				schema: 'song.schema.json'
			},
			companion: 'song.lrc'
		});
		expect(song.companion).toBe('[00:00] Hello');
		expect(song.versions.companion).toBeTruthy();
	});

	it('reads a file outside the workspace against its own folder', async () => {
		const root = tempDir();
		const outside = tempDir();
		write(root, 'inside/orders.json', '{}');
		write(root, 'outside/data.json', '{"note":"outside"}');
		const data = await readBesideFor(backend(root), {
			sessionId: 'session-1',
			path: join(outside, 'outside/data.json'),
			head: '{}',
			names: {
				aui: 'data.aui.json',
				css: 'data.css',
				schema: 'data.schema.json'
			}
		});
		expect(data.auiText).toBeUndefined();
		expect(data.folderAui).toEqual([]);
	});

	it('resolves pictures and embeds from the data folder, case-insensitively within the workspace', async () => {
		const root = tempDir();
		write(root, 'docs/report.md', '# Report');
		write(root, 'docs/img/logo.png', new Uint8Array([137, 80, 78, 71]));
		write(root, 'docs/data/sales.csv', 'a,b\n1,2\n');
		const api = backend(root);

		const image = await resolveBeside(api, {
			sessionId: 'session-1',
			path: 'docs/report.md',
			requestPath: 'img/Logo.PNG'
		});
		expect(image.kind).toBe('file');
		if (image.kind === 'file')
			expect(image.absolutePath).toBe(join(root, 'docs', 'img', 'logo.png'));

		const embedded = await resolveBeside(api, {
			sessionId: 'session-1',
			path: 'docs/report.md',
			requestPath: 'data/sales.csv'
		});
		expect(embedded.kind).toBe('file');

		const missing = await resolveBeside(api, {
			sessionId: 'session-1',
			path: 'docs/report.md',
			requestPath: 'later.md'
		});
		expect(missing).toMatchObject({ kind: 'missing' });
		const missingSound = await resolveBeside(api, {
			sessionId: 'session-1',
			path: 'docs/report.md',
			requestPath: 'later.mp3'
		});
		expect(missingSound).toMatchObject({ kind: 'missing' });
		const outside = await resolveBeside(api, {
			sessionId: 'session-1',
			path: 'docs/report.md',
			requestPath: '../../x.png'
		});
		expect(outside.kind).toBe('outside');
		const url = await resolveBeside(api, {
			sessionId: 'session-1',
			path: 'docs/report.md',
			requestPath: 'https://example.com/a.png'
		});
		expect(url.kind).toBe('notPath');

		const beside = await listBeside(api, {
			sessionId: 'session-1',
			path: 'docs/report.md'
		});
		expect(beside).toEqual(
			expect.arrayContaining(['data/sales.csv', 'img/logo.png', 'report.md'])
		);
	});

	it('resolves links to files, folders and missing paths', async () => {
		const root = tempDir();
		write(root, 'docs/report.md', '# Report');
		write(root, 'docs/setup.md', '# Install');
		write(root, 'docs/data/orders.csv', 'a\n1\n');
		const api = backend(root);

		await expect(
			resolveLink(api, {
				sessionId: 'session-1',
				path: 'docs/report.md',
				href: 'setup.md#install'
			})
		).resolves.toMatchObject({
			kind: 'file',
			path: 'docs/setup.md',
			fragment: 'install'
		});
		await expect(
			resolveLink(api, {
				sessionId: 'session-1',
				path: 'docs/report.md',
				href: '/docs/data/orders.csv'
			})
		).resolves.toMatchObject({ kind: 'file', path: 'docs/data/orders.csv' });
		await expect(
			resolveLink(api, {
				sessionId: 'session-1',
				path: 'docs/report.md',
				href: 'data/'
			})
		).resolves.toMatchObject({ kind: 'folder', path: 'docs/data' });
		await expect(
			resolveLink(api, {
				sessionId: 'session-1',
				path: 'docs/report.md',
				href: 'new.md'
			})
		).resolves.toMatchObject({ kind: 'missing' });
		await expect(
			resolveLink(api, {
				sessionId: 'session-1',
				path: 'docs/report.md',
				href: '../../outside.md'
			})
		).resolves.toEqual({ kind: 'outside' });
		await expect(
			resolveLink(api, {
				sessionId: 'session-1',
				path: 'docs/report.md',
				href: 'https://example.com/'
			})
		).resolves.toEqual({ kind: 'notPath' });
	});
});

describe('writing a DSH file against a version', () => {
	it('puts a byte order mark back on data and aui files, and strips it when reading aui', async () => {
		const root = tempDir();
		write(root, 'docs/orders.csv', '\ufeffid,n\r\n1,a\r\n');
		write(root, 'docs/orders.aui.json', '\ufeff{"amount":{"label":"Old"}}\r\n');
		const api = backend(root);
		const csv = join(root, 'docs', 'orders.csv');
		const aui = join(root, 'docs', 'orders.aui.json');
		const beside = await readBesideFor(api, {
			sessionId: 'session-1',
			path: 'docs/orders.csv',
			head: 'id,n\r\n1,a\r\n',
			names: {
				aui: 'orders.aui.json',
				css: 'orders.css',
				schema: 'orders.schema.json'
			}
		});
		expect(beside.auiText?.startsWith('\ufeff')).toBe(false);
		await writeFile(api, {
			sessionId: 'session-1',
			path: 'docs/orders.csv',
			text: 'id,n\r\n1,z\r\n',
			version: versionOf(csv),
			whole: true
		});
		await writeAui(api, {
			sessionId: 'session-1',
			path: 'docs/orders.csv',
			auiName: 'orders.aui.json',
			own: {
				text: '{"amount":{"label":"New"}}\r\n',
				version: beside.versions.aui,
				whole: true
			},
			folders: []
		});
		expect(readFileSync(csv, 'utf8')).toBe('\ufeffid,n\r\n1,z\r\n');
		expect(readFileSync(aui, 'utf8')).toBe(
			'\ufeff{"amount":{"label":"New"}}\r\n'
		);
	});

	it('keeps both byte order marks on a write', async () => {
		const root = tempDir();
		const twoMarks = new Uint8Array([
			0xef,
			0xbb,
			0xbf,
			0xef,
			0xbb,
			0xbf,
			...new TextEncoder().encode('a,1\n')
		]);
		write(root, 'docs/double.csv', twoMarks);
		const file = join(root, 'docs', 'double.csv');
		await writeFile(backend(root), {
			sessionId: 'session-1',
			path: 'docs/double.csv',
			text: '\ufeffa,2\n',
			version: versionOf(file),
			whole: true
		});
		const after = readFileSync(file);
		expect([...after.subarray(0, 6)]).toEqual([
			0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf
		]);
		expect(after.subarray(6).toString('utf8')).toBe('a,2\n');
	});

	it('tries once more when Windows refuses to replace a file', async () => {
		const root = tempDir();
		write(root, 'docs/orders.csv', 'a\n1\n');
		const api = backend(root);
		const base = api.fs!;
		const original = base.writeText!;
		let calls = 0;
		api.fs = {
			...base,
			async writeText(target, content, expected, signal, policy) {
				calls += 1;
				if (calls === 1)
					throw Object.assign(
						new Error('ReplaceFileW EIO (Win32 1175): file'),
						{ code: 'EIO' }
					);
				return original(target, content, expected, signal, policy);
			}
		};
		await writeFile(api, {
			sessionId: 'session-1',
			path: 'docs/orders.csv',
			text: 'a\n2\n',
			version: versionOf(join(root, 'docs/orders.csv')),
			whole: true
		});
		expect(calls).toBe(2);
		expect(readFileSync(join(root, 'docs/orders.csv'), 'utf8')).toBe('a\n2\n');
	});

	it('says a repeated replace refusal in plain words', async () => {
		const root = tempDir();
		write(root, 'docs/orders.csv', 'a\n1\n');
		const api = backend(root);
		const base = api.fs!;
		let calls = 0;
		api.fs = {
			...base,
			async writeText() {
				calls += 1;
				throw Object.assign(new Error('ReplaceFileW EIO (Win32 1175): file'), {
					code: 'EIO'
				});
			}
		};
		let message = '';
		try {
			await writeFile(api, {
				sessionId: 'session-1',
				path: 'docs/orders.csv',
				text: 'a\n2\n',
				version: versionOf(join(root, 'docs/orders.csv')),
				whole: true
			});
		} catch (error) {
			message = (error as Error).message;
		}
		expect(calls).toBe(2);
		expect(message).toMatch(/another program was using it\. Try again\./i);
		expect(message).not.toMatch(/1175|ReplaceFileW/);
	});

	it('writes when unchanged, and refuses when the file changed since it was read', async () => {
		const root = tempDir();
		write(root, 'docs/orders.aui.json', '{"amount":{"format":"money"}}');
		const api = backend(root);
		const first = await readBesideFor(api, {
			sessionId: 'session-1',
			path: 'docs/orders.csv',
			head: 'a\n1\n',
			names: {
				aui: 'orders.aui.json',
				css: 'orders.css',
				schema: 'orders.schema.json'
			}
		});
		const version = first.versions.aui;
		expect(version).toBeTruthy();

		await expect(
			writeFile(api, {
				sessionId: 'session-1',
				path: 'docs/orders.aui.json',
				text: '{"amount":{"format":"currency"}}',
				version
			})
		).resolves.toMatchObject({ version: expect.any(String) });
		expect(readFileSync(join(root, 'docs/orders.aui.json'), 'utf8')).toContain(
			'currency'
		);

		// Someone else changes the file on disk after the reader opened it.
		write(root, 'docs/orders.aui.json', '{"changed":"elsewhere"}');
		await expect(
			writeFile(api, {
				sessionId: 'session-1',
				path: 'docs/orders.aui.json',
				text: '{"amount":{"format":"percent"}}',
				version
			})
		).rejects.toMatchObject({ code: 'FS_STALE_VERSION' });
		expect(readFileSync(join(root, 'docs/orders.aui.json'), 'utf8')).toContain(
			'elsewhere'
		);
	});

	it('creates a missing aui file once and never overwrites it as new', async () => {
		const root = tempDir();
		write(root, 'docs/orders.csv', 'a\n1\n');
		const api = backend(root);
		await expect(
			writeFile(api, {
				sessionId: 'session-1',
				path: 'docs/orders.aui.json',
				text: '{"amount":{"format":"money"}}'
			})
		).resolves.toMatchObject({ version: expect.any(String) });
		expect(readFileSync(join(root, 'docs/orders.aui.json'), 'utf8')).toContain(
			'money'
		);
		await expect(
			writeFile(api, {
				sessionId: 'session-1',
				path: 'docs/orders.aui.json',
				text: '{"amount":{"format":"percent"}}'
			})
		).rejects.toMatchObject({ code: 'FS_NOT_OBSERVED' });
		expect(readFileSync(join(root, 'docs/orders.aui.json'), 'utf8')).toContain(
			'money'
		);
	});

	it('writes view edits into the own and folder aui files only when their versions match', async () => {
		const root = tempDir();
		const api = setupOrders(root);
		const read = await readOrders(api);
		await expect(
			writeOrdersView(api, read, {
				folderText: '{ "$": { "heading": "New shop" } }'
			})
		).resolves.toMatchObject({
			own: { version: expect.any(String) },
			folders: { 'docs/aui.json': { version: expect.any(String) } }
		});
		expect(readFileSync(join(root, 'docs/orders.aui.json'), 'utf8')).toContain(
			'money'
		);
		expect(readFileSync(join(root, 'docs/aui.json'), 'utf8')).toContain(
			'New shop'
		);

		write(root, 'docs/aui.json', '{ "$": { "heading": "Elsewhere" } }');
		await expect(
			writeAui(api, {
				sessionId: 'session-1',
				path: 'docs/orders.csv',
				auiName: 'orders.aui.json',
				folders: [
					{
						path: 'docs/aui.json',
						text: '{ "$": { "heading": "Mine" } }',
						version: read.versions.folderAui['docs/aui.json']
					}
				]
			})
		).rejects.toMatchObject({ code: 'FS_STALE_VERSION' });
		expect(readFileSync(join(root, 'docs/aui.json'), 'utf8')).toContain(
			'Elsewhere'
		);
	});

	it('checks every aui version before the first write', async () => {
		const root = tempDir();
		const api = setupOrders(root, '{ "heading": "Shop" }');
		const read = await readOrders(api);
		await expect(
			writeOrdersView(api, read, {
				folderText: '{ "heading": "Mine" }',
				folderVersion: 'stale'
			})
		).rejects.toMatchObject({ code: 'FS_STALE_VERSION' });
		expect(readFileSync(join(root, 'docs/orders.aui.json'), 'utf8')).toBe('{}');
		expect(readFileSync(join(root, 'docs/aui.json'), 'utf8')).toContain('Shop');
	});

	it('returns what was written when a later aui write fails', async () => {
		const root = tempDir();
		const api = setupOrders(root, '{ "heading": "Shop" }');
		const read = await readOrders(api);
		const base = api.fs!;
		let writes = 0;
		const original = base.writeText!;
		api.fs = {
			...base,
			async writeText(target, content, expected, signal, policy) {
				writes += 1;
				if (writes === 2)
					throw Object.assign(
						new Error('The file changed on disk since it was read.'),
						{ code: 'FS_STALE_VERSION' }
					);
				return original(target, content, expected, signal, policy);
			}
		};
		const result = await writeOrdersView(api, read, {
			folderText: '{ "heading": "Mine" }'
		});
		expect(result.own?.version).toBeTruthy();
		expect(result.folders['docs/aui.json']).toBeUndefined();
		expect(result.failed?.code).toBe('FS_STALE_VERSION');
		expect(readFileSync(join(root, 'docs/orders.aui.json'), 'utf8')).toContain(
			'money'
		);
		expect(readFileSync(join(root, 'docs/aui.json'), 'utf8')).toContain('Shop');
	});
});

describe('the host RPC channel', () => {
	function connect(backendValue: HostBackend) {
		let registered:
			| ((
					method: string,
					payload: unknown,
					signal: AbortSignal,
					peer: { principal?: { kind?: string } } | undefined
			  ) => Promise<unknown>)
			| undefined;
		let channel = '';
		const scope = {
			connection: {
				rpc: {
					handle(
						name: string,
						handler: (
							method: string,
							payload: unknown,
							signal: AbortSignal,
							peer: { principal?: { kind?: string } } | undefined
						) => Promise<unknown>
					) {
						channel = name;
						registered = handler;
						return Promise.resolve();
					}
				}
			},
			get: (name: string) => {
				if (name === 'fs') return backendValue.fs;
				if (name === 'workspaceFiles') return { scopeOf: backendValue.scopeOf };
				if (name === 'sandboxPolicy') return { resolve: () => undefined };
				if (name === 'sessions') return { get: () => undefined };
				return undefined;
			}
		};
		const ctx = scope;
		apply(ctx as never);
		expect(channel).toBe('/arbitrary-ui');
		return async (
			method: string,
			payload: unknown,
			peer: { principal?: { kind?: string } } = {
				principal: { kind: 'owner' }
			}
		) => {
			const answer = (await registered!(
				method,
				payload,
				new AbortController().signal,
				peer
			)) as { ok: boolean; value?: unknown; error?: { code: string } };
			return answer;
		};
	}
	it('requires owner access and answers the sidecar method', async () => {
		const root = tempDir();
		write(root, 'orders.csv', 'a\n1\n');
		write(root, 'orders.aui.json', '{"amount":{"format":"money"}}');
		const api = backend(root);
		const call = connect(api);
		const denied = await call(
			'beside',
			{ sessionId: 'session-1', path: 'orders.csv' },
			{ principal: { kind: 'guest' } }
		);
		expect(denied.ok).toBe(false);
		expect(denied.error?.code).toBe('arbitrary-ui/forbidden');
		const failed = await call('nope', {});
		expect(failed.ok).toBe(false);
		const ok = await call('beside', {
			sessionId: 'session-1',
			path: 'orders.csv',
			head: 'a\n1\n',
			names: {
				aui: 'orders.aui.json',
				css: 'orders.css',
				schema: 'orders.schema.json'
			}
		});
		expect(ok).toMatchObject({ ok: true });
		expect((ok.value as { auiText?: string }).auiText).toContain('money');
	});

	it('refuses a write when the conversation is not running and says to resume it', async () => {
		const root = tempDir();
		write(root, 'orders.csv', 'a\n1\n');
		const api = backend(root);
		const call = connect(api);
		const answered = await call('write', {
			sessionId: 'session-1',
			path: 'orders.csv',
			text: 'a\n2\n',
			version: versionOf(join(root, 'orders.csv')),
			whole: true
		});
		expect(answered.ok).toBe(false);
		expect((answered.error as { message?: string })?.message).toMatch(
			/resume/i
		);
		expect(readFileSync(join(root, 'orders.csv'), 'utf8')).toBe('a\n1\n');
	});
});
