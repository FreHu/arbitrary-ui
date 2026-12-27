// One mounted viewer in a shadow root: page styles, toolbar, light/dark scheme and edits.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	auiUneditable,
	editAui,
	type AuiEdit
} from '@arbitrary-ui/core/infer/aui-edit';
import {
	renamedInAui,
	type Renamed
} from '@arbitrary-ui/core/infer/aui-rename';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { rangeAfter } from '@arbitrary-ui/core/infer/text-shift';
import { routedEdits } from '@arbitrary-ui/core/input/sidecar-options';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import {
	typedUnwritten,
	writeTyped
} from '@arbitrary-ui/viewer/render/open-fields';
import { toast } from '@arbitrary-ui/viewer/render/toast';
import { mountOwnViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import {
	browserFormat,
	type SettingsStore
} from '@arbitrary-ui/viewer/settings.svelte.ts';
import type {
	TextChange,
	ViewerDoc,
	ViewerHost
} from '@arbitrary-ui/viewer/types';
import { sheetOf } from '../../element/src/styles';
import {
	mountToolbar,
	type MountedToolbar
} from '@arbitrary-ui/viewer/preview-page/toolbar';
import type { LoadedDocument } from './loader';
import { besidePaths, HostError, languageNow, withSidecars } from './loader';
import type { BesideResult } from './host-files';
import { folderBeside, type ViewerServices } from './services';
import { PREFIX as KEPT_PREFIX } from './kept';
import css from './dsh.css?inline';

function viewerSheet(): CSSStyleSheet {
	return sheetOf(css);
}

const colorSchemeNow = (): 'light' | 'dark' =>
	document.body.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light';

export const AUI_WRITE_TIMEOUT_MS = 30000;

type AuiWriteResult = Awaited<ReturnType<ViewerServices['writeAui']>>;

const fileKey = (file: Pick<LoadedDocument, 'sessionId' | 'path'>) =>
	`${file.sessionId}\u0000${file.path}`;

function sameBeside(a: BesideResult, b: BesideResult): boolean {
	if (
		a.versions.aui !== b.versions.aui
		|| a.versions.css !== b.versions.css
		|| a.versions.schema !== b.versions.schema
		|| a.versions.companion !== b.versions.companion
		|| a.whole.aui !== b.whole.aui
		|| stringify(a.schemaFiles) !== stringify(b.schemaFiles)
	)
		return false;
	const names = Object.keys(a.versions.folderAui);
	if (names.length !== Object.keys(b.versions.folderAui).length) return false;
	return names.every(
		(name) =>
			Object.hasOwn(b.versions.folderAui, name)
			&& Object.hasOwn(b.whole.folderAui, name)
			&& a.versions.folderAui[name] === b.versions.folderAui[name]
			&& a.whole.folderAui[name] === b.whole.folderAui[name]
	);
}

function withWriteLimit<T>(work: Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const limit = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() =>
				reject(
					new HostError(
						'The write timed out. Try again.',
						'arbitrary-ui/timeout'
					)
				),
			AUI_WRITE_TIMEOUT_MS
		);
	});
	return Promise.race([work, limit]).finally(() => {
		if (timer !== undefined) clearTimeout(timer);
	});
}

export interface ViewerHooks {
	/** Merged into every ViewerDoc, after the document's own fields. */
	chosen?: Partial<ViewerDoc>;
	/** Stable host callbacks, merged into the ViewerHost passed to mountViewer. */
	host?: Partial<ViewerHost>;
	/** Reads the file whole, when the reader chose Read all. */
	onReadWhole?: () => void;
	/** Reports the version a write produced, so the Host knows this tab made the change. */
	onVersion?: (version: string) => void;
}

/**
 * Mounts one document directly in a shadow root, as Orca and VS Code do. The page carries the
 * viewer's stylesheet, its toolbar and its light or dark scheme; every document update goes
 * through the one viewer handle.
 */
export class DocumentViewer {
	/** Holds the viewers open in this page, which share one kept store. */
	static readonly #open = new Set<DocumentViewer>();
	readonly #root: ShadowRoot;
	readonly #page: HTMLDivElement;
	readonly #observer: MutationObserver;
	readonly #rootObserver: MutationObserver;
	readonly #hooks: ViewerHooks;
	readonly #services: ViewerServices;
	readonly #toolbar: MountedToolbar;
	#viewer: ReturnType<typeof mountOwnViewer> | undefined;
	#current: LoadedDocument | undefined;
	#auiQueue: Promise<void> = Promise.resolve();
	#lastWrite:
		| { key: string; before: LoadedDocument; after: LoadedDocument }
		| undefined;

	constructor(
		container: HTMLElement,
		services: ViewerServices,
		kept: SettingsStore,
		hooks: ViewerHooks = {}
	) {
		this.#root =
			container.shadowRoot ?? container.attachShadow({ mode: 'open' });
		this.#root.adoptedStyleSheets = [viewerSheet()];
		this.#page = document.createElement('div');
		this.#page.className = 'au-page dsh-document';
		this.#page.dataset.colorScheme = colorSchemeNow();
		this.#syncPageAttributes();
		this.#root.append(this.#page);
		this.#hooks = hooks;
		this.#services = services;
		// The other tabs show a setting picked on this one.
		const shared: SettingsStore = {
			load: (key) => kept.load(key),
			save: (key, value) => {
				if (kept.load(key) === value) return;
				kept.save(key, value);
				for (const other of DocumentViewer.#open)
					if (other !== this) other.#toolbar.reload();
			}
		};
		this.#toolbar = mountToolbar(shared, () => this.#viewer, {
			target: this.#page,
			savesView: true,
			exports: {
				runtime: () => this.#services.runtime(),
				folder: this.#folder
			}
		});
		DocumentViewer.#open.add(this);
		// Another window writes the page's storage too.
		addEventListener('storage', this.#otherWindow);
		this.#observer = new MutationObserver(() => this.#applyColorScheme());
		this.#observer.observe(document.body, {
			attributes: true,
			attributeFilter: ['data-ds-dark-theme']
		});
		this.#rootObserver = new MutationObserver(() => this.#syncPageAttributes());
		this.#rootObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-text-size', 'data-page-width', 'data-fonts']
		});
		this.#syncPageAttributes();
	}

	#otherWindow = (e: StorageEvent) => {
		if (e.key?.startsWith(KEPT_PREFIX)) this.#toolbar.reload();
	};

	#syncPageAttributes() {
		const root = document.documentElement.dataset;
		for (const name of ['textSize', 'pageWidth', 'fonts'] as const) {
			const value = root[name];
			if (value === undefined) delete this.#page.dataset[name];
			else this.#page.dataset[name] = value;
		}
	}

	#applyColorScheme() {
		const scheme = colorSchemeNow();
		this.#page.dataset.colorScheme = scheme;
		this.#viewer?.update({ colorScheme: scheme });
	}

	#sayFailure(message: string, tone: 'warn' | 'error' = 'error') {
		const near = this.#page.querySelector('.au-root') ?? this.#page;
		toast(message, near, { tone, ms: 8000 });
	}

	#errorText(error: unknown): string {
		if (error instanceof HostError && error.code === 'arbitrary-ui/stale')
			return t('table.editStale');
		return t('common.failed', {
			reason: error instanceof Error ? error.message : String(error)
		});
	}

	#failedText(failed: { code?: string; message: string }): string {
		if (
			failed.code === 'FS_STALE_VERSION'
			|| failed.code === 'FS_NOT_OBSERVED'
			|| failed.code === 'arbitrary-ui/stale'
		)
			return t('table.editStale');
		return this.#errorText(new Error(failed.message));
	}

	#isStale(error: unknown): boolean {
		return error instanceof HostError && error.code === 'arbitrary-ui/stale';
	}

	#isStaleFailure(failed: { code?: string }): boolean {
		return (
			failed.code === 'FS_STALE_VERSION'
			|| failed.code === 'FS_NOT_OBSERVED'
			|| failed.code === 'arbitrary-ui/stale'
		);
	}

	#isTimeout(error: unknown): boolean {
		return error instanceof HostError && error.code === 'arbitrary-ui/timeout';
	}

	#isTimeoutFailure(failed: { code?: string }): boolean {
		return failed.code === 'arbitrary-ui/timeout';
	}

	#enqueueAui<T>(work: () => Promise<T>): Promise<T> {
		const next = this.#auiQueue.then(work, work);
		this.#auiQueue = next.then(
			() => undefined,
			() => undefined
		);
		return next;
	}

	#latestFor(key: string, fallback: LoadedDocument): LoadedDocument {
		const shown = this.#current;
		return shown && fileKey(shown) === key ? shown : fallback;
	}

	#applyResult(
		key: string,
		fallback: LoadedDocument,
		result: AuiWriteResult,
		ownText: string | undefined,
		folders: { path: string; text: string }[],
		discard: boolean
	) {
		const shown = this.#current;
		const target = shown && fileKey(shown) === key ? shown : fallback;
		this.#applyWritten(target.sidecars, result, ownText, folders);
		this.#adoptSidecars(key, fallback, target.sidecars, discard);
	}

	#applyWritten(
		sidecars: BesideResult,
		result: AuiWriteResult,
		ownText: string | undefined,
		folders: { path: string; text: string }[]
	) {
		if (ownText !== undefined && result.own !== undefined) {
			sidecars.auiText = ownText;
			if (result.own.version) sidecars.versions.aui = result.own.version;
		}
		for (const folder of folders) {
			const written = result.folders[folder.path];
			if (!written) continue;
			const file = sidecars.folderAui.find((f) => f.path === folder.path);
			if (file) file.text = folder.text;
			if (written.version)
				sidecars.versions.folderAui[folder.path] = written.version;
		}
	}

	#adoptSidecars(
		key: string,
		fallback: LoadedDocument,
		sidecars: BesideResult,
		discard: boolean
	) {
		const shown = this.#current;
		const target = shown && fileKey(shown) === key ? shown : fallback;
		const adopted = withSidecars(target, sidecars);
		if (shown && fileKey(shown) === key) {
			this.#render(adopted);
			if (discard) this.#toolbar.status.discard?.();
		} else {
			Object.assign(target, adopted);
		}
	}

	async #adoptFreshSidecars(
		key: string,
		fallback: LoadedDocument,
		fresh: LoadedDocument,
		result: AuiWriteResult,
		ownText: string | undefined,
		folders: { path: string; text: string }[]
	) {
		this.#applyWritten(fresh.sidecars, result, ownText, folders);
		this.#adoptSidecars(key, fallback, fresh.sidecars, false);
	}

	/** Reads the shown file's bytes back when it names itself (a sound or picture document). */
	#localFile = (path: string): Promise<Blob | undefined> => {
		const current = this.#current;
		if (!current) return Promise.resolve(undefined);
		if (current.kind === 'bytes' && path === current.name)
			return Promise.resolve(new Blob([current.data!]));
		return this.#services.localFile(current, path);
	};

	#filesBeside = (): Promise<string[]> => {
		const current = this.#current;
		if (!current) return Promise.resolve([]);
		return this.#services.filesBeside(current);
	};

	#folder = async () => {
		const current = this.#current;
		return current && folderBeside(this.#services, current);
	};

	#openLink = (href: string, how?: { beside?: boolean }) => {
		const current = this.#current;
		if (!current) return Promise.resolve({ noFolder: true } as const);
		return this.#services.openLink(current, href, how);
	};

	/** Writes a value changed in the preview into the file, against the version it was read at. */
	#writeText = async (change: TextChange): Promise<string | undefined> => {
		const current = this.#current;
		if (!current || current.kind !== 'text') return t('table.editRefused');
		if (!current.whole) return t('table.editRefused');
		const was = current.text;
		const at = rangeAfter(change, change.of, was);
		if (!at) return t('table.editStale');
		if (was.slice(at.start, at.end) !== change.was) return t('table.editStale');
		const text = was.slice(0, at.start) + change.text + was.slice(at.end);
		try {
			const written = await this.#services.writeText(current, text);
			const shown = this.#current;
			if (!shown || fileKey(shown) !== fileKey(current)) return undefined;
			if (
				shown.version !== current.version
				&& shown.version !== written.version
			) {
				this.#lastWrite = undefined;
				try {
					const fresh = await this.#services.reload(shown);
					const now = this.#current;
					if (now && fileKey(now) === fileKey(current)) {
						this.#render(fresh);
						this.#hooks.onVersion?.(fresh.version);
					}
				} catch (error) {
					this.#sayFailure(this.#errorText(error));
				}
				return undefined;
			}
			const next: LoadedDocument = {
				...shown,
				text,
				version: written.version ?? shown.version
			};
			this.#lastWrite = {
				key: fileKey(current),
				before: shown,
				after: next
			};
			this.#render(next);
			this.#hooks.onVersion?.(next.version);
			return undefined;
		} catch (error) {
			return this.#errorText(error);
		}
	};

	/** Follows a column or markdown block renamed in the text through the aui file beside it. */
	#renamed = (renamed: Renamed) => {
		const current = this.#current;
		if (!current) return;
		const key = fileKey(current);
		const backup = this.#lastWrite?.key === key ? this.#lastWrite : undefined;
		inBackground(
			this.#enqueueAui(() => this.#applyRename(key, current, renamed, backup))
		);
	};

	async #applyRename(
		key: string,
		fallback: LoadedDocument,
		renamed: Renamed,
		backup:
			| { key: string; before: LoadedDocument; after: LoadedDocument }
			| undefined
	) {
		const current = this.#latestFor(key, fallback);
		const before = current.sidecars.auiText;
		if (
			before === undefined
			|| !current.sidecars.whole.aui
			|| auiUneditable(before)
		)
			return;
		const after = renamedInAui(before, renamed);
		if (after === before) return;
		let result: AuiWriteResult;
		try {
			result = await withWriteLimit(
				this.#services.writeAui(current, {
					auiName: sidecarNames(current.name).aui,
					own: {
						text: after,
						version: current.sidecars.versions.aui,
						whole: current.sidecars.whole.aui
					},
					folders: []
				})
			);
		} catch (error) {
			if (
				this.#isStale(error)
				&& (await this.#retryRename(key, fallback, renamed))
			)
				return;
			if (
				this.#isTimeout(error)
				&& (await this.#renameStands(key, fallback, renamed))
			)
				return;
			await this.#revertRename(key, backup, error);
			return;
		}
		if (result.failed) {
			if (
				this.#isStaleFailure(result.failed)
				&& (await this.#retryRename(key, fallback, renamed))
			)
				return;
			if (
				this.#isTimeoutFailure(result.failed)
				&& (await this.#renameStands(key, fallback, renamed))
			)
				return;
			await this.#revertRename(
				key,
				backup,
				new HostError(result.failed.message, result.failed.code)
			);
			return;
		}
		this.#applyResult(key, fallback, result, after, [], false);
	}

	/** Reads the latest aui file after a stale rename and applies the rename to it. */
	async #retryRename(
		key: string,
		fallback: LoadedDocument,
		renamed: Renamed
	): Promise<boolean> {
		const current = this.#latestFor(key, fallback);
		const fresh = await this.#freshForRename(key, fallback);
		if (!fresh) return false;
		const before = fresh.sidecars.auiText;
		if (
			before === undefined
			|| !fresh.sidecars.whole.aui
			|| auiUneditable(before)
		)
			return false;
		const after = renamedInAui(before, renamed);
		if (after === before) {
			await this.#adoptFreshSidecars(
				key,
				fallback,
				fresh,
				{ folders: {} },
				undefined,
				[]
			);
			return true;
		}
		try {
			const result = await withWriteLimit(
				this.#services.writeAui(current, {
					auiName: sidecarNames(current.name).aui,
					own: {
						text: after,
						version: fresh.sidecars.versions.aui,
						whole: fresh.sidecars.whole.aui
					},
					folders: []
				})
			);
			if (result.failed) return false;
			await this.#adoptFreshSidecars(key, fallback, fresh, result, after, []);
			return true;
		} catch (error) {
			if (
				this.#isTimeout(error)
				&& (await this.#renameStands(key, fallback, renamed))
			)
				return true;
			return false;
		}
	}

	/** Says whether the aui file now holds the renamed name after a timed-out write. */
	async #renameStands(
		key: string,
		fallback: LoadedDocument,
		renamed: Renamed
	): Promise<boolean> {
		const fresh = await this.#freshForRename(key, fallback);
		if (!fresh) return false;
		const text = fresh.sidecars.auiText;
		if (text === undefined || !fresh.sidecars.whole.aui || auiUneditable(text))
			return false;
		if (renamedInAui(text, renamed) !== text) return false;
		await this.#adoptFreshSidecars(
			key,
			fallback,
			fresh,
			{ folders: {} },
			undefined,
			[]
		);
		return true;
	}

	async #freshForRename(
		key: string,
		fallback: LoadedDocument
	): Promise<LoadedDocument | undefined> {
		const current = this.#latestFor(key, fallback);
		try {
			const fresh = await withWriteLimit(this.#services.reload(current));
			return fresh && fileKey(fresh) === key ? fresh : undefined;
		} catch {
			return undefined;
		}
	}

	/** Takes a data-file rename back when its aui file could not follow it. */
	async #revertRename(
		key: string,
		backup:
			| { key: string; before: LoadedDocument; after: LoadedDocument }
			| undefined,
		error: unknown
	) {
		const shown = this.#current;
		if (
			backup
			&& backup.key === key
			&& shown
			&& fileKey(shown) === key
			&& shown.kind === 'text'
			&& shown.version === backup.after.version
			&& shown.text === backup.after.text
		) {
			try {
				const written = await this.#services.writeText(
					shown,
					backup.before.text
				);
				const version = written.version ?? shown.version;
				const now = this.#current;
				if (now && fileKey(now) === key) {
					const reverted: LoadedDocument = {
						...now,
						text: backup.before.text,
						version
					};
					this.#render(reverted);
					this.#hooks.onVersion?.(version);
					this.#sayFailure(this.#errorText(error));
					return;
				}
			} catch {
				// Report the rename failure; the file is now visibly out of step.
			}
		}
		this.#sayFailure(this.#errorText(error));
	}

	/** Writes the reader's view changes into the aui file or folder file they came from. */
	#saveView = (edits: AuiEdit[], always?: boolean, atOnce?: boolean) => {
		// Another window may have turned saving at once off, its event not here yet: ask the storage.
		if (atOnce && !this.#toolbar.savesViewNow()) return;
		if (always) this.#toolbar.alwaysSave();
		const current = this.#current;
		if (!current || !edits.length) return;
		const key = fileKey(current);
		inBackground(
			this.#enqueueAui(() => this.#saveViewNow(key, current, edits))
		);
	};

	async #saveViewNow(key: string, fallback: LoadedDocument, edits: AuiEdit[]) {
		const current = this.#latestFor(key, fallback);
		const routed = routedEdits(edits, current.shown.sources);
		const auiName = sidecarNames(current.name).aui;
		const ownBefore = current.sidecars.auiText ?? '';
		let ownAfter: string | undefined;
		if (routed.own.length) {
			if (!current.sidecars.whole.aui) {
				this.#sayFailure(t('table.editRefused'));
				return;
			}
			if (auiUneditable(ownBefore)) {
				this.#sayFailure(t('app.saveViewInvalid', { file: auiName }), 'warn');
				return;
			}
			const after = editAui(ownBefore, routed.own);
			if (after !== ownBefore) ownAfter = after;
		}
		const folders: {
			path: string;
			text: string;
			version?: string;
			whole: boolean;
		}[] = [];
		for (const [path, into] of routed.folders) {
			const file = current.sidecars.folderAui.find((f) => f.path === path);
			const before = file?.text ?? '';
			if (!current.sidecars.whole.folderAui[path]) {
				this.#sayFailure(t('table.editRefused'));
				return;
			}
			if (auiUneditable(before)) {
				this.#sayFailure(t('app.saveViewInvalid', { file: path }), 'warn');
				return;
			}
			const after = editAui(before, into);
			if (after !== before)
				folders.push({
					path,
					text: after,
					version: current.sidecars.versions.folderAui[path],
					whole: current.sidecars.whole.folderAui[path]
				});
		}
		if (ownAfter === undefined && folders.length === 0) return;
		try {
			const result = await withWriteLimit(
				this.#services.writeAui(current, {
					auiName,
					...(ownAfter !== undefined && {
						own: {
							text: ownAfter,
							version: current.sidecars.versions.aui,
							whole: current.sidecars.whole.aui
						}
					}),
					folders
				})
			);
			this.#applyResult(
				key,
				fallback,
				result,
				ownAfter,
				folders,
				!result.failed
			);
			if (result.failed) this.#sayFailure(this.#failedText(result.failed));
		} catch (error) {
			this.#sayFailure(this.#errorText(error));
		}
	}

	#docOf(loaded: LoadedDocument): ViewerDoc {
		const markdown = isMarkdownName(loaded.name);
		return {
			format: browserFormat(),
			theme: '',
			language: languageNow(),
			colorScheme: colorSchemeNow(),
			...this.#hooks.chosen,
			...this.#toolbar.chosen,
			...loaded.shown.doc,
			fileProblems: loaded.shown.problems,
			// The file's text as it is now: changes are written into it.
			text: loaded.text,
			document: `${loaded.sessionId}:${loaded.path}`,
			readWhole: loaded.shown.doc.part
				? () => this.#hooks.onReadWhole?.()
				: undefined,
			writeText: loaded.kind === 'text' ? this.#writeText : undefined,
			renamed: loaded.kind === 'text' ? this.#renamed : undefined,
			saveView: this.#saveView,
			...(markdown && { view: 'preview' as const })
		};
	}

	/** Shows `loaded`, unless it is what shows already. */
	show(loaded: LoadedDocument) {
		const current = this.#current;
		if (
			current
			&& current.sessionId === loaded.sessionId
			&& current.path === loaded.path
			&& current.kind === loaded.kind
			&& current.version === loaded.version
			&& (current.kind === 'bytes' || current.text === loaded.text)
			&& (current.shown.doc.part === undefined)
				=== (loaded.shown.doc.part === undefined)
			&& sameBeside(current.sidecars, loaded.sidecars)
		)
			return;
		this.#toolbar.showsMarkdown(isMarkdownName(loaded.name));
		this.#render(loaded);
	}

	/** Holds what the files beside the document are watched by, and which they are. */
	#watching: { files: string; stop: AbortController } | undefined;
	/** Says a read of them waits its turn: a change meanwhile is read with it. */
	#besideDue = false;

	/** Watches the files beside `loaded`, unless they are watched already. */
	#watchBeside(loaded: LoadedDocument) {
		const paths = besidePaths(loaded);
		const files = [fileKey(loaded), ...paths].join('\n');
		if (this.#watching?.files === files) return;
		this.#watching?.stop.abort();
		const stop = new AbortController();
		this.#watching = { files, stop };
		inBackground(
			this.#services.watchBeside(loaded, paths, stop.signal, () => {
				if (this.#besideDue || stop.signal.aborted) return;
				this.#besideDue = true;
				// In turn with this tab's own writes, or one of them could be taken for another program's.
				inBackground(
					this.#enqueueAui(() => this.#readBesideAgain(stop.signal))
				);
			})
		);
	}

	/** Shows the files beside the document as they are on disk now, the document as it is. */
	async #readBesideAgain(signal: AbortSignal) {
		this.#besideDue = false;
		const current = this.#current;
		if (!current || signal.aborted) return;
		const fresh = await this.#services.readBeside(current, signal);
		if (signal.aborted || sameBeside(current.sidecars, fresh)) return;
		if (fresh.versions.companion === current.sidecars.versions.companion) {
			this.#adoptSidecars(fileKey(current), current, fresh, false);
			return;
		}
		// The one that joins the document is part of what the document reads as.
		const again = await this.#services.reload(current, {}, signal);
		if (!signal.aborted) this.show(again);
	}

	/** Shows `loaded`, mounting the viewer on the first document. */
	#render(loaded: LoadedDocument) {
		this.#current = loaded;
		this.#watchBeside(loaded);
		const doc = this.#docOf(loaded);
		if (this.#viewer) this.#viewer.update(doc);
		else
			this.#viewer = mountOwnViewer(this.#page, doc, {
				localFile: this.#localFile,
				filesBeside: this.#filesBeside,
				openLink: this.#openLink,
				fillsWindow: true,
				savesAtOnce: true,
				// On the toolbar.
				opensSearch: true,
				viewStatus: this.#toolbar.status,
				canEdit: (on, why) => this.#toolbar.canEdit(on, why),
				...this.#hooks.host
			});
	}

	/** Brings the heading a link named into view. */
	heading(fragment: string) {
		this.#viewer?.heading(fragment);
	}

	search() {
		this.#viewer?.search();
	}

	destroy() {
		this.#watching?.stop.abort();
		DocumentViewer.#open.delete(this);
		removeEventListener('storage', this.#otherWindow);
		this.#observer.disconnect();
		this.#rootObserver.disconnect();
		const end = () => {
			const gone = this.#viewer?.destroy();
			this.#viewer = undefined;
			return Promise.all([Promise.resolve(gone), this.#toolbar.destroy()]);
		};
		// Leaving a field writes it, and so does closing the tab over it: nothing here would ask.
		inBackground(typedUnwritten() ? writeTyped().then(end, end) : end());
		this.#page.remove();
	}
}
