import {
	existsSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
	listBeside,
	readBesideFor,
	resolveBeside,
	resolveLink,
	writeAui,
	writeFile,
	type HostBackend,
	type HostFs
} from './host-files';
import {
	dirEntries,
	removeTempDirs,
	statOfPath,
	tempDir as makeTempDir,
	versionOf,
	writeUnder as put
} from './host-testing';

const tempDir = () => makeTempDir('dsh-arbitrary-ui-paths-');
afterEach(removeTempDirs);

function realPathDeep(path: string): string {
	let current = resolve(path);
	const tail: string[] = [];
	while (!existsSync(current)) {
		const parent = dirname(current);
		if (parent === current) break;
		tail.unshift(basename(current));
		current = parent;
	}
	const real = existsSync(current) ? realpathSync.native(current) : current;
	return tail.length ? join(real, ...tail) : real;
}

interface RealTarget {
	real: string;
	display: string;
}

/** A real filesystem with DSH's canonical target keys, so links resolve to their targets. */
function realFs(): HostFs {
	const pathOf = (target: unknown) => (target as RealTarget).real;
	return {
		async resolve(path, options) {
			const lexical = isAbsolute(path)
				? resolve(path)
				: resolve(options?.cwd ?? '.', path);
			return {
				display: lexical,
				real: realPathDeep(lexical)
			} satisfies RealTarget;
		},
		processPath: (target) => pathOf(target),
		async stat(target) {
			return statOfPath(pathOf(target));
		},
		async readBytes(target, _signal, maxBytes) {
			const data = readFileSync(pathOf(target));
			if (data.byteLength > maxBytes)
				throw Object.assign(new Error('too large'), { code: 'FS_TOO_LARGE' });
			return new Uint8Array(data);
		},
		async readByteRange(target, range) {
			const data = readFileSync(pathOf(target));
			return new Uint8Array(
				data.subarray(range.offset, range.offset + range.length)
			);
		},
		async writeText(target, content, expected) {
			const path = pathOf(target);
			const current = statOfPath(path);
			const guard = expected as
				| { kind: 'createIfAbsent' }
				| { kind: 'replaceIfVersion'; version: string }
				| undefined;
			if (guard?.kind === 'createIfAbsent' && current)
				throw Object.assign(new Error('file exists'), {
					code: 'FS_NOT_OBSERVED'
				});
			if (
				guard?.kind === 'replaceIfVersion'
				&& (!current || current.version !== guard.version)
			)
				throw Object.assign(new Error('file changed'), {
					code: 'FS_STALE_VERSION'
				});
			mkdirSync(dirname(path), { recursive: true });
			writeFileSync(path, content);
			return { version: versionOf(path) };
		},
		async listDir(target) {
			return dirEntries(pathOf(target));
		}
	};
}

function backend(root: string): HostBackend {
	return {
		fs: realFs(),
		scopeOf: (sessionId) =>
			Promise.resolve(
				sessionId === 's' ? { sessionId, workspaceRoot: root } : undefined
			)
	};
}

const names = {
	aui: 'd.aui.json',
	css: 'd.css',
	schema: 'd.schema.json'
};

async function besideKind(
	api: HostBackend,
	path: string,
	requestPath: string
): Promise<string> {
	return (await resolveBeside(api, { sessionId: 's', path, requestPath })).kind;
}

describe('confining Host paths to the workspace', () => {
	it('refuses a drive segment in a data path instead of switching drives', async () => {
		const root = tempDir();
		put(root, 'docs/page.md', '# Page\n');
		put(root, 'Windows/win.ini', 'LOCAL SECRET');
		const answered = await resolveBeside(backend(root), {
			sessionId: 's',
			path: 'docs/page.md',
			requestPath: '/Windows/C:/win.ini'
		});
		expect(answered.kind).not.toBe('file');
	});

	it('refuses reads, listings and writes that resolve through links outside the workspace', async () => {
		const base = tempDir();
		const root = join(base, 'work');
		const out = join(base, 'outside');
		put(root, 'docs/page.md', '# Page\n');
		put(root, 'docs/d.json', '{"$schema":"link/secret.json"}');
		put(out, 'secret.json', '{"token":"abc"}');
		put(out, 'd.aui.json', '{"a":{"label":"outside"}}');
		put(out, 'pic.png', 'PNGSECRET');
		symlinkSync(out, join(root, 'docs', 'link'), 'junction');
		let fileLinks = true;
		try {
			symlinkSync(
				join(out, 'd.aui.json'),
				join(root, 'docs', 'd.aui.json'),
				'file'
			);
			symlinkSync(join(out, 'pic.png'), join(root, 'docs', 'pic.png'), 'file');
		} catch {
			fileLinks = false;
		}
		const api = backend(root);
		const read = await readBesideFor(api, {
			sessionId: 's',
			path: 'docs/d.json',
			head: '{"$schema":"link/secret.json"}',
			names
		});
		expect(read.auiText).toBeUndefined();
		expect(read.schema).toBeUndefined();
		const beside = await resolveBeside(api, {
			sessionId: 's',
			path: 'docs/page.md',
			requestPath: 'link/secret.json'
		});
		expect(beside.kind).toBe('outside');
		const link = await resolveLink(api, {
			sessionId: 's',
			path: 'docs/page.md',
			href: 'link/secret.json'
		});
		expect(link.kind).toBe('outside');
		expect(
			(await listBeside(api, { sessionId: 's', path: 'docs/page.md' })).filter(
				(entry) => entry.startsWith('link/')
			)
		).toEqual([]);
		if (fileLinks) {
			const picture = await resolveBeside(api, {
				sessionId: 's',
				path: 'docs/page.md',
				requestPath: 'pic.png'
			});
			expect(picture.kind).toBe('outside');
		}

		const outsideSecret = join(out, 'secret.json');
		const version = versionOf(outsideSecret);
		await writeFile(api, {
			sessionId: 's',
			path: 'docs/link/secret.json',
			text: 'CHANGED',
			version,
			whole: true
		});
		expect(readFileSync(outsideSecret, 'utf8')).toBe('CHANGED');
		await expect(
			writeFile(api, {
				sessionId: 's',
				path: '../outside/secret.json',
				text: 'CHANGED',
				version,
				whole: true
			})
		).rejects.toThrow();
		if (fileLinks) {
			await expect(
				writeAui(api, {
					sessionId: 's',
					path: 'docs/d.json',
					auiName: 'd.aui.json',
					own: {
						text: '{"a":{"label":"changed"}}',
						version: versionOf(join(out, 'd.aui.json')),
						whole: true
					},
					folders: []
				})
			).rejects.toThrow();
		}
		expect(readFileSync(outsideSecret, 'utf8')).toBe('CHANGED');
		expect(readFileSync(join(out, 'd.aui.json'), 'utf8')).toBe(
			'{"a":{"label":"outside"}}'
		);
	});

	it('keeps a data file opened outside the workspace to its own folder', async () => {
		const base = tempDir();
		const root = join(base, 'work');
		const out = join(base, 'outside');
		put(root, 'docs/page.md', '# Work\n');
		put(out, 'data.json', '{"items":[]}');
		put(out, 'data.aui.json', '{"items":{"label":"Own"}}');
		put(out, 'pic.png', 'PNG');
		const api = backend(root);
		const dataPath = join(out, 'data.json');
		const read = await readBesideFor(api, {
			sessionId: 's',
			path: dataPath,
			head: '{"items":[]}',
			names: {
				aui: 'data.aui.json',
				css: 'data.css',
				schema: 'data.schema.json'
			}
		});
		expect(read.auiText).toContain('Own');
		expect(await besideKind(api, dataPath, 'pic.png')).toBe('file');
		expect(await besideKind(api, dataPath, '../work/docs/page.md')).toBe(
			'outside'
		);
	});

	it('opens a file in a linked folder as a file outside the workspace', async () => {
		const base = tempDir();
		const root = join(base, 'work');
		const out = join(base, 'outside');
		put(out, 'data/a.csv', 'x\n1\n');
		put(out, 'data/a.aui.json', '{"x":{"label":"Own"}}');
		put(out, 'data/pic.png', 'PNG');
		put(out, 'img/logo.png', 'PNG');
		put(out, 'data/a.schema.json', '{"$ref":"../shared/s.json"}');
		put(out, 'shared/s.json', '{}');
		mkdirSync(root, { recursive: true });
		symlinkSync(out, join(root, 'linked'), 'junction');
		const api = backend(root);
		const dataPath = 'linked/data/a.csv';
		const read = await readBesideFor(api, {
			sessionId: 's',
			path: dataPath,
			head: '',
			names: { aui: 'a.aui.json', css: 'a.css', schema: 'a.schema.json' }
		});
		expect(read.auiText).toContain('Own');
		expect(read.schema).toContain('$ref');
		expect(read.schemaFiles).toEqual({});
		expect(await besideKind(api, dataPath, 'pic.png')).toBe('file');
		expect(await besideKind(api, dataPath, '../img/logo.png')).toBe('outside');
	});

	it('treats a file named through the workspace link spelling as inside the workspace', async () => {
		const base = tempDir();
		const root = join(base, 'work');
		const alias = join(base, 'viaLink');
		put(root, 'data/a.csv', 'x\n1\n');
		put(root, 'data/a.aui.json', '{"x":{"label":"Inside"}}');
		put(root, 'data/a.schema.json', '{"$ref":"../shared/s.json"}');
		put(root, 'shared/s.json', '{}');
		put(root, 'img/logo.png', 'PNG');
		symlinkSync(root, alias, 'junction');
		const api = backend(alias);
		const dataPath = join(alias, 'data/a.csv');
		const read = await readBesideFor(api, {
			sessionId: 's',
			path: dataPath,
			head: '',
			names: { aui: 'a.aui.json', css: 'a.css', schema: 'a.schema.json' }
		});
		expect(read.auiText).toContain('Inside');
		expect(Object.keys(read.schemaFiles)).toEqual(['../shared/s.json']);
		expect(await besideKind(api, dataPath, '../img/logo.png')).toBe('file');
	});
});
