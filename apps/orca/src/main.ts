// Runs the Orca custom editor: shows the file Orca opens with the viewer, in Orca's light or dark.
// Orca gives the editor the file's text or bytes, never its name or path: nothing beside the file (its aui
// file, embeds, links to other files) can be read, and the page names the file's type
// (src/plugin-files.ts).
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { writeTyped } from '@arbitrary-ui/viewer/render/open-fields';
import { resolvedLanguage } from '@arbitrary-ui/core/i18n/index';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { rangeAfter } from '@arbitrary-ui/core/infer/text-shift';
import { mountOwnViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import type { TextChange, ViewerDoc } from '@arbitrary-ui/viewer/types';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { browserFormat } from '@arbitrary-ui/viewer/settings.svelte.ts';
import { docShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import { mountToolbar } from '@arbitrary-ui/viewer/preview-page/toolbar';
import { mount } from 'svelte';
import WhatsNewDialog from '@arbitrary-ui/viewer/changelog/WhatsNewDialog.svelte';
import { keptInStorage, type KeptInStorage } from './kept';
import { whatsNewInEditor, type HostCall } from './whats-new';
import '@arbitrary-ui/shipped/preview-page.css';
import './orca.css';
import '@arbitrary-ui/shipped/install';

/** Describes what Orca sends an editor, as its frame API types it (`orca/frame`). */
interface OrcaDocument {
	/** Rises with each document Orca sends, not with the editor's own edits. */
	version: number;
	readOnly: boolean;
	/** Matched suffix Orca sends for `bytes` documents (e.g. `.mp3`). */
	fileType?: string;
	content:
		| { kind: 'text'; text: string }
		| { kind: 'bytes'; bytes: ArrayBuffer };
}

/** Describes the editor font Orca uses (`editor.readTypography`). */
interface Typography {
	cssFontFamily: string;
	fontSize: number;
}

/** Describes the part of `window.orca` the editor calls. */
interface OrcaFrame {
	readonly locale: string;
	on(event: 'theme', handler: () => unknown): unknown;
	on(
		event: 'editor.typography.changed',
		handler: (t: Typography) => unknown
	): unknown;
	/** Asks for pending edits before Orca saves; Orca waits for a returned promise. */
	on(event: 'editor.flush', handler: () => unknown): unknown;
	host: {
		call(method: string, params?: unknown): Promise<unknown>;
		has(method: string): boolean;
	};
	document?: {
		onDidChange(handler: (d: OrcaDocument) => void): { dispose(): void };
		/**
		 * Replaces the whole text, made against document `baseVersion`. Rejects with `conflict`,
		 * `too_large` or `not_permitted` (read-only).
		 */
		applyEdit(edit: {
			baseVersion: number;
			content: { kind: 'text'; text: string };
		}): Promise<null>;
	};
	shell: {
		/** Opens an `http:`, `https:` or `mailto:` URL in the system's browser; needs a click or key press. */
		openExternal(url: string): Promise<unknown>;
	};
}

declare const orca: OrcaFrame;

/** Reads light or dark from the class Orca marks `<html>` with. */
const colorScheme = (): 'light' | 'dark' =>
	document.documentElement.classList.contains('light') ? 'light' : 'dark';

/** Sets the editor font Orca uses as the one the preview's stylesheet reads. */
function useTypography(t: Typography) {
	const root = document.documentElement.style;
	root.setProperty('--vscode-editor-font-family', t.cssFontFamily);
	root.setProperty('--vscode-editor-font-size', `${t.fontSize}px`);
}

/** Gives a name for the file, of the type its editor's page names: the viewer reads markdown, YAML and TOML by it. */
const fileName = () =>
	`file.${document.documentElement.dataset.fileType ?? 'txt'}`;

/**
 * Opens the web and mail links the page shows through Orca. The frame may navigate only within the
 * plugin's own folder, so a link's own click would do nothing; Orca's `shell.openExternal` opens it
 * in the browser, asking first for a host the reader hasn't allowed. The click is found through
 * shadow roots (composedPath), where the viewer may draw.
 */
function opensLinksThroughOrca() {
	addEventListener(
		'click',
		(e) => {
			if (e.defaultPrevented || e.button !== 0) return;
			const link = e
				.composedPath()
				.find((t): t is HTMLAnchorElement => t instanceof HTMLAnchorElement);
			if (!link?.href || !/^(https?|mailto):/i.test(link.href)) return;
			e.preventDefault();
			inBackground(orca.shell.openExternal(link.href));
		},
		true
	);
}

/** Holds how long (ms) after reading what is kept a tab reads it no more: Orca counts a plugin's messages. */
const READ_AGAIN = 1000;

/** Reads what another tab picked meanwhile as this one comes to the front: Edit, the display settings. */
function followOtherTabs(store: KeptInStorage, reload: () => void) {
	let readAt = Date.now();
	const read = () => {
		if (document.hidden || Date.now() - readAt < READ_AGAIN) return;
		readAt = Date.now();
		inBackground(store.refresh().then((fresh) => void (fresh && reload())));
	};
	document.addEventListener('visibilitychange', read);
	addEventListener('focus', read);
}

async function start() {
	opensLinksThroughOrca();
	const language = orca.locale.toLowerCase();
	const name = fileName();
	const markdown = isMarkdownName(name);

	if (orca.host.has('editor.readTypography')) {
		const t = await orca.host.call('editor.readTypography').catch(() => null);
		if (t) useTypography(t as Typography);
		orca.on('editor.typography.changed', useTypography);
	}

	let viewer: ReturnType<typeof mountOwnViewer> | undefined;
	orca.on('theme', () => viewer?.update({ colorScheme: colorScheme() }));
	// What's new after an update, over the file; its setting among the toolbar's display settings.
	const call: HostCall = (method, params) => orca.host.call(method, params);
	const news = whatsNewInEditor(call);
	mount(WhatsNewDialog, { target: document.body, props: { news } });
	// Orca refusing the read says nothing: the next editor asks again.
	news.start().catch((e: unknown) => console.warn(e));
	const store = await keptInStorage(call);
	const toolbar = mountToolbar(store, () => viewer, { whatsNew: news });
	followOtherTabs(store, () => toolbar.reload());
	toolbar.showsMarkdown(markdown);

	/** Tells whether the reader chose Read all: the file reads whole from then on, as it changes too. */
	let readWhole = false;
	let docs = 0;
	/** Holds the document Orca sent last, with the text the editor's accepted edits made of it. */
	let current: OrcaDocument | undefined;
	/** Holds the write in flight, which a save waits for. */
	let writing: Promise<unknown> = Promise.resolve();

	/**
	 * Writes a value changed in the preview into Orca's document, as the whole new text against the
	 * version Orca sent last. Orca never sends an accepted edit back, so the preview is shown the
	 * new text here.
	 */
	async function writeText(c: TextChange): Promise<string | undefined> {
		const d = current;
		const api = orca.document;
		if (!d || !api || d.content.kind !== 'text') return t('table.editRefused');
		const was = d.content.text;
		// Orca may have sent another text since the preview read this one.
		const at = rangeAfter(c, c.of, was);
		if (!at) return t('table.editStale');
		const text = was.slice(0, at.start) + c.text + was.slice(at.end);
		const edit = api.applyEdit({
			baseVersion: d.version,
			content: { kind: 'text', text }
		});
		writing = edit.catch(() => undefined);
		try {
			await edit;
		} catch (e) {
			const code = (e as { code?: unknown } | undefined)?.code ?? e;
			return code === 'conflict' || String(code).includes('conflict')
				? t('table.editStale')
				: t('table.editRefused');
		}
		const next: OrcaDocument = { ...d, content: { kind: 'text', text } };
		current = next;
		await show(next);
		return undefined;
	}
	// A field still open writes first: what is typed in it is saved with the rest.
	orca.on('editor.flush', () => writeTyped({ stay: true }).then(() => writing));

	/** Names the currently shown document (`fileType` on `bytes` editors beats the page's fallback). */
	let shownName = name;

	async function show(d: OrcaDocument) {
		current = d;
		const suffix = d.fileType?.replace(/^\./, '');
		shownName = suffix ? `file.${suffix}` : name;
		const doc = ++docs;
		const text =
			d.content.kind === 'bytes'
				? new Uint8Array(d.content.bytes)
				: d.content.text;
		// Nothing beside it: Orca gives the editor no path.
		const s = await docShown(
			{ name: shownName, text },
			{},
			language,
			readWhole
		);
		// A newer one came while this was read.
		if (doc !== docs || !s.doc) return;
		const next: ViewerDoc = {
			format: browserFormat(),
			// Orca's colors, which orca.css lays under the page: no built-in theme over them.
			theme: '',
			language,
			colorScheme: colorScheme(),
			...toolbar.chosen,
			...s.doc,
			schemaFrom: { alone: true },
			webMedia: { sites: [], blocked: true },
			// Set either way: the viewer keeps what an update leaves out.
			writeText: d.readOnly || !orca.document ? undefined : writeText,
			readWhole: () => {
				readWhole = true;
				inBackground(show(d));
			},
			...(markdown && { view: 'preview' as const })
		};
		document.documentElement.lang = resolvedLanguage(
			next.language,
			next.catalogs
		);
		if (viewer) viewer.update(next);
		else
			viewer = mountOwnViewer(document.getElementById('app')!, next, {
				showInSource: (_, path) => viewer?.reveal(path),
				localFile: (path) =>
					Promise.resolve(
						path === shownName && current?.content.kind === 'bytes'
							? new Blob([current.content.bytes])
							: undefined
					),
				openLink: () => Promise.resolve({ noFolder: true }),
				fillsWindow: true,
				// On the toolbar.
				opensSearch: true,
				viewStatus: toolbar.status,
				canEdit: (on, why) => toolbar.canEdit(on, why)
			});
	}

	orca.document?.onDidChange((d) => inBackground(show(d)));
}

inBackground(start());
