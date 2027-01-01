// Runs the Orca custom editor: shows the file Orca opens with the viewer, in Orca's light or dark.
// Orca gives the editor the file's text or bytes, never its name or path: nothing beside the file (its aui
// file, embeds, links to other files) can be read, and the page names the file's type
// (src/plugin-files.ts).
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { writeTyped } from '@arbitrary-ui/viewer/render/open-fields';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { changedText } from '@arbitrary-ui/core/infer/text-shift';
import type { TextChange } from '@arbitrary-ui/viewer/types';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { PreviewPage } from '@arbitrary-ui/viewer/preview-page/page';
import { opensWebLinks } from '@arbitrary-ui/viewer/preview-page/web-links';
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
	// The frame may navigate only within the plugin's own folder, so a link's own click would do
	// nothing. Orca asks first for a host the reader hasn't allowed.
	opensWebLinks((url) => inBackground(orca.shell.openExternal(url)));
	const language = orca.locale.toLowerCase();
	const name = fileName();

	if (orca.host.has('editor.readTypography')) {
		const t = await orca.host.call('editor.readTypography').catch(() => null);
		if (t) useTypography(t as Typography);
		orca.on('editor.typography.changed', useTypography);
	}

	// What's new after an update, over the file; its setting among the toolbar's display settings.
	const call: HostCall = (method, params) => orca.host.call(method, params);
	const news = whatsNewInEditor(call);
	mount(WhatsNewDialog, { target: document.body, props: { news } });
	// Orca refusing the read says nothing: the next editor asks again.
	news.start().catch((e: unknown) => console.warn(e));
	const store = await keptInStorage(call);
	const page: PreviewPage = new PreviewPage(
		store,
		{
			colorScheme,
			localFile: (path) =>
				Promise.resolve(
					path === shownName && current?.content.kind === 'bytes'
						? new Blob([current.content.bytes])
						: undefined
				),
			// Nothing beside it: Orca gives the editor no path.
			filesBeside: undefined,
			linkPlaces: undefined,
			openLink: () => Promise.resolve({ noFiles: true }),
			schemas: 'alone',
			showInSource: (_, path) => page.viewer?.reveal(path),
			save: 'host',
			problems: 'page',
			canEdit: undefined,
			fillsWindow: true
		},
		{ whatsNew: news }
	);
	orca.on('theme', () => page.recolored());
	followOtherTabs(store, () => page.toolbar.reload());
	page.toolbar.showsMarkdown(isMarkdownName(name), true);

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
		const text = changedText(c, was);
		if (text === undefined) return t('table.editStale');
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
		const text =
			d.content.kind === 'bytes'
				? new Uint8Array(d.content.bytes)
				: d.content.text;
		const shown = await page.read(
			name,
			{ name: shownName, text },
			{},
			language
		);
		if (!shown?.doc) return;
		page.show({
			id: name,
			shown,
			language,
			// Orca's colors, which orca.css lays under the page: no built-in theme over them.
			theme: '',
			webMedia: { sites: [], blocked: true },
			again: () => inBackground(show(d)),
			edits:
				d.readOnly || !orca.document
					? undefined
					: {
							write: writeText,
							renamed: undefined,
							savesOver: false,
							asTyped: undefined
						},
			// No aui file, so nowhere to keep a view.
			saveView: undefined,
			savesView: undefined,
			openAui: undefined
		});
	}

	orca.document?.onDidChange((d) => inBackground(show(d)));
}

inBackground(start());
