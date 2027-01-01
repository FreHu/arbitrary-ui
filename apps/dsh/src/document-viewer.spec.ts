import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import { besideShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import { HostError, type LoadedDocument } from './loader';
import type { Kept } from '@arbitrary-ui/viewer/preview-page/kept';
import type { BesideResult } from './host-files';

interface CapturedDoc {
	writeText(change: unknown): Promise<string | undefined>;
	renamed(rename: unknown): void;
	saveView(edits: unknown[], always?: boolean, atOnce?: boolean): void;
	auiOptions?: Record<string, unknown>;
	fileProblems?: { name: string; error: string }[];
	name?: string;
	text?: string;
	document?: string;
}

const captured = vi.hoisted(() => ({
	doc: undefined as CapturedDoc | undefined,
	updates: 0,
	toasts: [] as string[],
	/** Holds each mounted toolbar's store, and how often it was told to read it again. */
	toolbars: [] as { store: Kept; reloads: number }[],
	/** Holds what listens for another window writing the page's storage. */
	storage: [] as ((e: { key: string }) => void)[],
	/** Hears the viewer go. */
	destroyed: undefined as (() => void) | undefined
}));

vi.mock('@arbitrary-ui/core/i18n/language.svelte', () => ({
	t: (key: string, values?: { reason?: string }) =>
		values?.reason ? `${key}: ${values.reason}` : key,
	uiLanguage: () => 'en'
}));
vi.mock('@arbitrary-ui/viewer/render/in-background', async (original) => ({
	...(await original<object>()),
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
			destroy: async () => void captured.destroyed?.()
		};
	}
}));
vi.mock('@arbitrary-ui/viewer/settings.svelte.ts', () => ({
	browserFormat: () => ({})
}));
vi.mock('../../element/src/styles', () => ({
	sheetOf: () => ({})
}));
vi.mock('@arbitrary-ui/viewer/preview-page/toolbar', () => ({
	mountToolbar: (store: Kept) => {
		const toolbar = { store, reloads: 0 };
		captured.toolbars.push(toolbar);
		return {
			chosen: {},
			status: { discard() {} },
			showsMarkdown() {},
			viewShown: () => 'preview',
			canEdit() {},
			reload: () => toolbar.reloads++,
			savesViewNow: () => store.load('arbitrary-ui:saves-view') === 'on',
			destroy: async () => {}
		};
	}
}));

const element = () => ({
	className: '',
	dataset: {} as Record<string, string>,
	append() {},
	remove() {},
	querySelector: () => null,
	// The page is drawn in a shadow root: the html around it is DeepSeek Harness's.
	getRootNode: () => new ShadowRoot()
});

beforeEach(() => {
	captured.doc = undefined;
	captured.updates = 0;
	captured.destroyed = undefined;
	captured.toasts.length = 0;
	vi.stubGlobal('document', {
		documentElement: { dataset: {}, lang: 'en' },
		body: {
			hasAttribute: () => false,
			dataset: {}
		},
		createElement: element
	});
	captured.storage.length = 0;
	vi.stubGlobal(
		'addEventListener',
		(type: string, listener: (e: { key: string }) => void) => {
			if (type === 'storage') captured.storage.push(listener);
		}
	);
	vi.stubGlobal('ShadowRoot', class {});
	vi.stubGlobal('removeEventListener', () => {});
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
		readBeside: async () => baseSidecars,
		watchBeside: async () => {},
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

const baseSidecars: BesideResult = {
	schemaFiles: {},
	folderAui: [],
	versions: { folderAui: {} },
	whole: { aui: true, folderAui: {} }
};

/** Holds a loaded document as loadDocument gives it, what shows worked out of its sidecars. */
const loaded = ({
	part,
	...overrides
}: Partial<LoadedDocument> & {
	part?: DocumentPart;
} = {}): LoadedDocument => {
	const file = {
		sessionId: 's',
		path: 'orders.csv',
		name: 'orders.csv',
		version: 'v1',
		kind: 'text' as const,
		text: 'id,name\n1,Acme\n',
		whole: true,
		sidecars: baseSidecars,
		...overrides
	};
	const beside = besideShown(file.name, file.sidecars, 'en');
	const { name, text } = file;
	return {
		...file,
		shown: { ...beside, doc: { ...beside.doc, name, text, part } }
	};
};

function sidecarsWith(auiText: string, version = 'a1'): BesideResult {
	return {
		...baseSidecars,
		versions: { aui: version, folderAui: {} },
		auiText
	};
}

type Viewer = Awaited<ReturnType<typeof mountViewer>>;

const show = (viewer: Viewer, overrides: Parameters<typeof loaded>[0] = {}) =>
	viewer.show(loaded(overrides));

const rename = (from: string, to: string) =>
	captured.doc!.renamed({
		kind: 'column',
		table: [],
		names: [],
		others: false,
		taken: false,
		from,
		to
	});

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
	reloadSidecars: BesideResult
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

	it('writes what is typed in an open field as its tab closes, before the viewer goes', async () => {
		const viewer = await mountViewer();
		show(viewer);
		const { noteField } =
			await import('@arbitrary-ui/viewer/render/open-fields');
		const done: string[] = [];
		const leave = noteField({
			ofText: true,
			changed: () => true,
			text: () => 'mine',
			finish: async () => {
				done.push('written');
				await captured.doc!.writeText(ACME);
				return true;
			}
		});
		captured.destroyed = () => done.push('gone');
		viewer.destroy();
		await expect.poll(() => done).toEqual(['written', 'gone']);
		leave();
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

	it('shows a file beside the data as saved elsewhere, reading only those files', async () => {
		const watched: { paths: string[]; signal: AbortSignal; say: () => void }[] =
			[];
		let beside = baseSidecars;
		let reads = 0;
		let reloads = 0;
		const viewer = await mountViewer({
			watchBeside: async (
				_file: unknown,
				paths: string[],
				signal: AbortSignal,
				say: () => void
			) => void watched.push({ paths, signal, say }),
			readBeside: async () => {
				reads += 1;
				return beside;
			},
			reload: async () => {
				reloads += 1;
			}
		});
		show(viewer, { path: 'exports/orders.csv' });
		expect(watched[0].paths).toEqual([
			'exports/orders.aui.json',
			'exports/orders.css',
			'exports/orders.schema.json',
			'exports/aui.json'
		]);
		// A report of the files as they are changes nothing.
		watched[0].say();
		await vi.waitFor(() => expect(reads).toBe(1));
		const { updates } = captured;
		beside = {
			...baseSidecars,
			css: '.a {}',
			schema: '{"$ref": "defs.json"}',
			schemaPath: 'orders.schema.json',
			schemaFiles: { 'defs.json': '{}' },
			versions: { css: 'c1', schema: 's1', folderAui: {} }
		};
		watched[0].say();
		watched[0].say();
		await vi.waitFor(() =>
			expect((captured.doc as { css?: string }).css).toBe('.a {}')
		);
		expect(captured.updates).toBe(updates + 1);
		expect(reads).toBe(2);
		// The file its schema names is watched from then on, in place of the first watch.
		expect(watched).toHaveLength(2);
		expect(watched[0].signal.aborted).toBe(true);
		expect(watched[1].paths).toContain('exports/defs.json');
		viewer.destroy();
		expect(watched[1].signal.aborted).toBe(true);
		expect(reloads).toBe(0);
	});

	it('reads a song again when its lyrics changed', async () => {
		let say = () => {};
		const lyrics = (companion: string): BesideResult => ({
			...baseSidecars,
			versions: { companion, folderAui: {} }
		});
		const song = { name: 'a.csv', path: 'a.csv' };
		const viewer = await mountViewer({
			watchBeside: async (...a: unknown[]) => void (say = a[3] as () => void),
			readBeside: async () => lyrics('l2'),
			reload: async () =>
				loaded({ ...song, text: 'with,lyrics\n', sidecars: lyrics('l2') })
		});
		show(viewer, { ...song, sidecars: lyrics('l1') });
		say();
		await vi.waitFor(() => expect(captured.doc!.text).toBe('with,lyrics\n'));
	});

	it('has the other tabs read a setting picked on one, not that one', async () => {
		await mountViewer();
		await mountViewer();
		const [first, second] = captured.toolbars.slice(-2);
		first.store.save('arbitrary-ui:saves-view', 'on');
		expect([first.reloads, second.reloads]).toEqual([0, 1]);
	});

	it('hands the viewer what is wrong in an aui file, to show for as long as it is wrong', async () => {
		const viewer = await mountViewer();
		const wrong = '{"name":{"lable":"Name"}}\n';
		const named = () => captured.doc!.fileProblems?.map((p) => p.name);
		show(viewer, { sidecars: sidecarsWith(wrong, 'a1') });
		expect(named()).toEqual(['orders.aui.json']);
		show(viewer, { sidecars: sidecarsWith('{}\n', 'a2') });
		expect(named()).toEqual([]);
		expect(captured.toasts).toEqual([]);
	});

	it('reads the settings again when another window changes one', async () => {
		await mountViewer();
		captured.storage.at(-1)!({
			key: 'dsh-arbitrary-ui:kept:arbitrary-ui:saves-view'
		});
		expect(captured.toolbars.at(-1)!.reloads).toBe(1);
		captured.storage.at(-1)!({ key: 'someone-else' });
		expect(captured.toolbars.at(-1)!.reloads).toBe(1);
	});

	it('writes no view by itself once saving at once was turned off elsewhere, but writes on a click', async () => {
		let writes = 0;
		const viewer = await mountViewer({
			writeAui: async () => {
				writes += 1;
				return { own: { version: 'a2' }, folders: {} };
			}
		});
		show(viewer, { sidecars: sidecarsWith('{}\n', 'a1') });
		const edit = [{ pattern: 'name', option: 'label', value: 'Client' }];
		// The store says nothing was turned on.
		captured.doc!.saveView(edit, undefined, true);
		await new Promise((done) => setTimeout(done));
		expect(writes).toBe(0);
		captured.doc!.saveView(edit);
		await vi.waitFor(() => expect(writes).toBe(1));
	});

	it('says why a save failed with one period after the reason', async () => {
		const viewer = await mountViewer({
			writeAui: () => Promise.reject(new Error('The disk is full.'))
		});
		show(viewer, {
			sidecars: sidecarsWith('{"name":{"label":"First"}}\n', 'a1')
		});
		captured.doc!.saveView([
			{ pattern: 'name', option: 'label', value: 'One' }
		]);
		await vi.waitFor(() =>
			expect(captured.toasts).toEqual(['common.failed: The disk is full'])
		);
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
