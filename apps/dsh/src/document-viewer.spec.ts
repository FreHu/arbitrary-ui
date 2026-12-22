import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	HostError,
	refreshSidecars,
	type LoadedDocument,
	type Sidecars
} from './loader';

interface CapturedDoc {
	writeText(change: unknown): Promise<string | undefined>;
	renamed(rename: unknown): void;
	saveView(edits: unknown[], always?: boolean): void;
	auiOptions?: Record<string, unknown>;
	name?: string;
	text?: string;
	document?: string;
}

const captured = vi.hoisted(() => ({
	doc: undefined as CapturedDoc | undefined,
	updates: 0,
	toasts: [] as string[]
}));

vi.mock('@arbitrary-ui/core/i18n/language.svelte', () => ({
	t: (key: string, values?: { reason?: string }) =>
		values?.reason ? `${key}: ${values.reason}` : key,
	uiLanguage: () => 'en'
}));
vi.mock('@arbitrary-ui/viewer/render/in-background', () => ({
	inBackground: (work: Promise<unknown>) => work.catch(() => {})
}));
vi.mock('@arbitrary-ui/viewer/render/toast', () => ({
	toast: (message: string) => {
		captured.toasts.push(message);
	}
}));
vi.mock('@arbitrary-ui/viewer/mount.svelte.ts', () => ({
	mountOwnViewer: (_page: unknown, doc: CapturedDoc) => {
		captured.doc = doc;
		return {
			update(changes: Record<string, unknown>) {
				Object.assign(doc, changes);
				captured.updates += 1;
			},
			heading() {},
			search() {},
			destroy: async () => {}
		};
	}
}));
vi.mock('@arbitrary-ui/viewer/settings.svelte.ts', () => ({
	browserFormat: () => ({})
}));
vi.mock('../../element/src/styles', () => ({
	sheetOf: () => ({})
}));
vi.mock('../../vscode/src/webview/toolbar', () => ({
	mountToolbar: () => ({
		chosen: {},
		status: { discard() {} },
		showsMarkdown() {},
		canEdit() {},
		destroy: async () => {}
	})
}));

const element = () => ({
	className: '',
	dataset: {} as Record<string, string>,
	append() {},
	remove() {},
	querySelector: () => null
});

beforeEach(() => {
	captured.doc = undefined;
	captured.updates = 0;
	captured.toasts.length = 0;
	vi.stubGlobal('document', {
		documentElement: { dataset: {}, lang: 'en' },
		body: {
			hasAttribute: () => false,
			dataset: {}
		},
		createElement: element
	});
	vi.stubGlobal(
		'MutationObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

async function mountViewer(
	overrides: Record<string, unknown> = {},
	hooks: { onVersion?: (version: string) => void } = {}
) {
	const { DocumentViewer } = await import('./document-viewer');
	const services = {
		localFile: async () => undefined,
		filesBeside: async () => [],
		openLink: async () => ({ noFolder: true }),
		reload: async () => undefined,
		writeText: async () => ({ version: 'v2' }),
		writeAui: async () => ({ folders: {} }),
		...overrides
	};
	const container = {
		shadowRoot: undefined as unknown,
		attachShadow: () => ({
			adoptedStyleSheets: [],
			append() {}
		})
	};
	const viewer = new DocumentViewer(
		container as unknown as HTMLElement,
		services as never,
		{
			load: () => undefined,
			save() {}
		} as never,
		hooks
	);
	return viewer;
}

async function mountViewerRecordingWrites() {
	const writes: unknown[] = [];
	const viewer = await mountViewer({
		writeText: async (...args: unknown[]) => {
			writes.push(args);
			return { version: 'v2' };
		}
	});
	return { viewer, writes };
}

const baseSidecars: Sidecars = {
	options: {},
	auiFiles: [],
	css: '',
	problems: [],
	auiInvalid: false,
	sources: {},
	folderAui: [],
	versions: { folderAui: {} },
	whole: { aui: true, folderAui: {} }
};

const loaded = (overrides: Partial<LoadedDocument> = {}): LoadedDocument => ({
	sessionId: 's',
	path: 'orders.csv',
	name: 'orders.csv',
	version: 'v1',
	kind: 'text',
	text: 'id,name\n1,Acme\n',
	whole: true,
	sidecars: baseSidecars,
	...overrides
});

function sidecarsWith(auiText: string, version = 'a1'): Sidecars {
	return refreshSidecars('orders.csv', {
		...baseSidecars,
		versions: { aui: version, folderAui: {} },
		auiText
	});
}

type Viewer = Awaited<ReturnType<typeof mountViewer>>;

const show = (viewer: Viewer, overrides: Partial<LoadedDocument> = {}) =>
	viewer.show(loaded(overrides));

const rename = (from: string, to: string) =>
	captured.doc!.renamed({ kind: 'column', table: [], from, to });

const optionKeys = () => Object.keys(captured.doc!.auiOptions ?? {}).sort();

const ACME = {
	start: 10,
	end: 14,
	text: 'Beta',
	was: 'Acme',
	of: 'id,name\n1,Acme\n'
};

const RENAME_OF = 'name,tax\nAcme,1\n';
const RENAME_BESIDE = '{"name":{"label":"Name"},"tax":{"format":"money"}}\n';
const RENAME_AFTER = '{"total":{"label":"Name"},"tax":{"format":"money"}}\n';

async function mountRenameCase(overrides: Record<string, unknown>) {
	const viewer = await mountViewer(overrides);
	show(viewer, {
		text: RENAME_OF,
		sidecars: sidecarsWith(RENAME_BESIDE)
	});
	expect(
		await captured.doc!.writeText({
			start: 0,
			end: 4,
			text: 'total',
			was: 'name',
			of: RENAME_OF
		})
	).toBeUndefined();
	return viewer;
}

async function mountTimedRename(
	answer: () => Promise<{
		own?: { version?: string };
		folders: Record<string, { version?: string }>;
	}>,
	reloadSidecars: Sidecars
) {
	const counts = { data: 0, aui: 0, reload: 0 };
	await mountRenameCase({
		writeText: async () => {
			counts.data += 1;
			return { version: `v${counts.data + 1}` };
		},
		writeAui: async () => {
			counts.aui += 1;
			return answer();
		},
		reload: async () => {
			counts.reload += 1;
			return loaded({
				version: 'v2',
				text: 'total,tax\nAcme,1\n',
				sidecars: reloadSidecars
			});
		}
	});
	return counts;
}

describe('document viewer writes', () => {
	it('refuses to write a text that was not read whole', async () => {
		const { viewer, writes } = await mountViewerRecordingWrites();
		show(viewer, { whole: false });
		expect(await captured.doc!.writeText(ACME)).toBeTruthy();
		expect(writes).toEqual([]);
	});

	it('reports the version each text write returns, so the Host does not reload its tab', async () => {
		const versions: string[] = [];
		const viewer = await mountViewer(
			{},
			{ onVersion: (version: string) => versions.push(version) }
		);
		show(viewer);
		expect(await captured.doc!.writeText(ACME)).toBeUndefined();
		expect(versions).toEqual(['v2']);
	});

	it('queues aui writes and takes over their versions and options for the same session and path', async () => {
		const requests: {
			file: { sessionId: string; path: string };
			own: { text: string; version?: string };
		}[] = [];
		const gates: (() => void)[] = [];
		let auiVersion = 1;
		const viewer = await mountViewer({
			writeAui: async (
				file: { sessionId: string; path: string },
				request: { own: { text: string; version?: string } }
			) => {
				requests.push({
					file: { sessionId: file.sessionId, path: file.path },
					own: request.own
				});
				await new Promise<void>((resolve) => gates.push(resolve));
				auiVersion += 1;
				return { own: { version: `a${auiVersion}` }, folders: {} };
			}
		});
		show(viewer, {
			text: 'name,tax\nAcme,1\n',
			sidecars: sidecarsWith(
				'{"name":{"label":"Name"},"tax":{"format":"money"}}\n'
			)
		});
		rename('name', 'total');
		await vi.waitFor(() => expect(requests.length).toBe(1));
		expect(
			await captured.doc!.writeText({
				start: 9,
				end: 13,
				text: 'Beta',
				was: 'Acme',
				of: 'name,tax\nAcme,1\n'
			})
		).toBeUndefined();
		rename('tax', 'vat');
		gates.shift()!();
		await vi.waitFor(() => expect(requests.length).toBe(2));
		expect(requests[1].file).toEqual({ sessionId: 's', path: 'orders.csv' });
		expect(requests[1].own.version).toBe('a2');
		expect(requests[1].own.text).toContain('"total"');
		expect(requests[1].own.text).toContain('"vat"');
		gates.shift()!();
		await vi.waitFor(() => expect(optionKeys()).toEqual(['total', 'vat']));
	});

	it('re-reads a stale aui file and applies the rename to it', async () => {
		const writes: { version?: string; text: string }[] = [];
		let dataWrites = 0;
		const viewer = await mountViewer({
			writeText: async () => {
				dataWrites += 1;
				return { version: 'v3' };
			},
			writeAui: async (
				_file: unknown,
				request: { own: { text: string; version?: string } }
			) => {
				writes.push({
					text: request.own.text,
					version: request.own.version
				});
				if (writes.length === 1)
					throw new HostError(
						'The file changed on disk since it was read.',
						'arbitrary-ui/stale'
					);
				return { own: { version: 'a3' }, folders: {} };
			},
			reload: async () =>
				loaded({
					sidecars: sidecarsWith(
						'{"name":{"label":"Fresh"},"tax":{"format":"money"}}\n',
						'a2'
					)
				})
		});
		show(viewer, {
			text: 'name,tax\nAcme,1\n',
			sidecars: sidecarsWith(
				'{"name":{"label":"Name"},"tax":{"format":"money"}}\n'
			)
		});
		rename('name', 'total');
		await vi.waitFor(() => expect(writes.length).toBe(2));
		expect(writes[1].version).toBe('a2');
		expect(writes[1].text).toContain('"total"');
		expect(writes[1].text).toContain('Fresh');
		expect(dataWrites).toBe(0);
		await vi.waitFor(() => expect(optionKeys()).toEqual(['tax', 'total']));
	});

	it('keeps another file on screen when a late write for the previous file settles', async () => {
		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const viewer = await mountViewer({
			writeText: async () => {
				await gate;
				return { version: 'v2' };
			}
		});
		show(viewer, {
			path: 'o.csv',
			name: 'o.csv',
			text: 'id,name\n1,Acme\n'
		});
		const late = captured.doc!.writeText(ACME);
		show(viewer, {
			path: 'p.csv',
			name: 'p.csv',
			text: 'id,name\n1,Other\n'
		});
		release();
		expect(await late).toBeUndefined();
		expect(captured.doc!.name).toBe('p.csv');
		expect(captured.doc!.text).toBe('id,name\n1,Other\n');
		expect(captured.doc!.document).toBe('s:p.csv');
	});

	it('leaves the viewer alone when a reload brings the same version again', async () => {
		const viewer = await mountViewer();
		show(viewer);
		const updates = captured.updates;
		show(viewer);
		expect(captured.updates).toBe(updates);
	});

	it('updates when Read all brings the whole document at the same version', async () => {
		const viewer = await mountViewer();
		show(viewer, { part: { shown: 1, total: 2 } });
		const updates = captured.updates;
		show(viewer);
		expect(captured.updates).toBe(updates + 1);
	});

	it('takes changed aui versions on Read the file again and saves against them', async () => {
		const requests: { own?: { version?: string; text: string } }[] = [];
		const viewer = await mountViewer({
			writeAui: async (
				_file: unknown,
				request: { own?: { version?: string; text: string } }
			) => {
				requests.push(request);
				return { own: { version: 'a3' }, folders: {} };
			}
		});
		show(viewer, {
			sidecars: sidecarsWith('{"name":{"label":"First"}}\n', 'a1')
		});
		const updates = captured.updates;
		show(viewer, {
			sidecars: sidecarsWith('{"name":{"label":"Second"}}\n', 'a2')
		});
		expect(captured.updates).toBe(updates + 1);
		expect(JSON.stringify(captured.doc!.auiOptions)).toContain('Second');
		captured.doc!.saveView([
			{ pattern: 'name', option: 'label', value: 'Saved' }
		]);
		await vi.waitFor(() => expect(requests.length).toBe(1));
		expect(requests[0].own?.version).toBe('a2');
	});

	it('times out a stuck aui write, lets later saves run and says so', async () => {
		vi.useFakeTimers();
		const { AUI_WRITE_TIMEOUT_MS } = await import('./document-viewer');
		const requests: { own?: { text: string } }[] = [];
		const viewer = await mountViewer({
			writeAui: async (_file: unknown, request: { own?: { text: string } }) => {
				requests.push(request);
				if (requests.length === 1) return new Promise<never>(() => {});
				return { own: { version: 'a2' }, folders: {} };
			}
		});
		show(viewer, {
			sidecars: sidecarsWith('{"name":{"label":"First"}}\n', 'a1')
		});
		captured.doc!.saveView([
			{ pattern: 'name', option: 'label', value: 'One' }
		]);
		await vi.advanceTimersByTimeAsync(0);
		expect(requests.length).toBe(1);
		captured.doc!.saveView([
			{ pattern: 'name', option: 'label', value: 'Two' }
		]);
		await vi.advanceTimersByTimeAsync(AUI_WRITE_TIMEOUT_MS + 50);
		expect(requests.length).toBe(2);
		expect(captured.toasts.join(' ')).toMatch(/timed out/i);
	});

	it('reads again when a slow write returns after another version is shown', async () => {
		let release!: (written: { version?: string }) => void;
		const gate = new Promise<{ version?: string }>((resolve) => {
			release = resolve;
		});
		let reloads = 0;
		const viewer = await mountViewer({
			writeText: async () => await gate,
			reload: async () => {
				reloads += 1;
				return loaded({
					version: 'v3',
					text: 'id,name\n1,Acme\n2,External\n'
				});
			}
		});
		show(viewer, {
			version: 'v0',
			text: 'id,name\n1,Acme\n'
		});
		const pending = captured.doc!.writeText({
			start: 10,
			end: 14,
			text: 'Mine',
			was: 'Acme',
			of: 'id,name\n1,Acme\n'
		});
		show(viewer, {
			version: 'v2',
			text: 'id,name\n1,Example\n'
		});
		release({ version: 'v1' });
		expect(await pending).toBeUndefined();
		expect(reloads).toBe(1);
		expect(captured.doc!.text).toBe('id,name\n1,Acme\n2,External\n');
	});

	it('writes an edit at the place it moved to after another program adds a row', async () => {
		const writes: string[] = [];
		const viewer = await mountViewer({
			writeText: async (_file: unknown, text: string) => {
				writes.push(text);
				return { version: 'v2' };
			}
		});
		const of = 'id,name\n1,aaa\n2,bbb\n';
		const start = of.indexOf('bbb');
		show(viewer, { text: 'id,name\n0,new\n1,aaa\n2,bbb\n' });
		const result = await captured.doc!.writeText({
			start,
			end: start + 3,
			text: 'BBB',
			was: 'bbb',
			of
		});
		expect(result).toBeUndefined();
		expect(writes).toEqual(['id,name\n0,new\n1,aaa\n2,BBB\n']);
	});

	it('writes nothing when the edit has no certain place in the shown text', async () => {
		const { viewer, writes } = await mountViewerRecordingWrites();
		const of = 'h\nx\nx\n';
		show(viewer, { text: 'h\nx\nx\nx\n' });
		const result = await captured.doc!.writeText({
			start: 4,
			end: 5,
			text: 'Y',
			was: 'x',
			of
		});
		expect(result).toBe('table.editStale');
		expect(writes).toEqual([]);
	});

	it('allows an aui write 30 seconds and keeps a rename answered within that time', async () => {
		vi.useFakeTimers();
		const counts = await mountTimedRename(
			async () => {
				await new Promise((resolve) => setTimeout(resolve, 1500));
				return { own: { version: 'a2' }, folders: {} };
			},
			sidecarsWith(RENAME_AFTER, 'a2')
		);
		rename('name', 'total');
		await vi.advanceTimersByTimeAsync(2000);
		expect(counts).toEqual({ data: 1, aui: 1, reload: 0 });
		expect(optionKeys()).toEqual(['tax', 'total']);
		expect(captured.toasts).toEqual([]);
	});

	it('keeps a timed-out rename when reading the aui file shows the new name', async () => {
		vi.useFakeTimers();
		const counts = await mountTimedRename(
			async () => new Promise<never>(() => {}),
			sidecarsWith(RENAME_AFTER, 'a2')
		);
		rename('name', 'total');
		await vi.advanceTimersByTimeAsync(31000);
		expect(counts).toEqual({ data: 1, aui: 1, reload: 1 });
		expect(optionKeys()).toEqual(['tax', 'total']);
		expect(captured.toasts).toEqual([]);
	});

	it('takes a timed-out rename back when the aui file does not hold the new name', async () => {
		vi.useFakeTimers();
		const counts = await mountTimedRename(
			async () => new Promise<never>(() => {}),
			sidecarsWith(RENAME_BESIDE)
		);
		rename('name', 'total');
		await vi.advanceTimersByTimeAsync(31000);
		expect(counts).toEqual({ data: 2, aui: 1, reload: 1 });
		expect(captured.doc!.text).toBe('name,tax\nAcme,1\n');
		expect(captured.toasts.join(' ')).toMatch(/timed out/i);
	});
});
