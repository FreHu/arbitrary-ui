// Runs the Orca custom editor: shows the file Orca opens with the viewer, in Orca's light or dark.
// Orca gives the editor the file's text, never its name or path: nothing beside the file (its aui
// file, embeds, links to other files) can be read, and the page names the file's type
// (src/plugin-files.ts).
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { resolvedLanguage } from '@arbitrary-ui/core/i18n/index';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { mountViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import { browserFormat } from '@arbitrary-ui/viewer/settings.svelte.ts';
import type { DocMessage } from '../../vscode/src/protocol';
import { kept } from '../../vscode/src/webview/kept';
import { docShown } from '../../vscode/src/webview/message-shown';
import { mountToolbar } from '../../vscode/src/webview/toolbar';
import '../../vscode/src/webview/webview.css';
import './orca.css';
import '@arbitrary-ui/shipped/install';

/** Describes what Orca sends a text editor, as its frame API types it (`orca/frame`). */
interface OrcaDocument {
	content: { kind: 'text'; text: string } | { kind: 'bytes' };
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
	host: {
		call(method: string, params?: unknown): Promise<unknown>;
		has(method: string): boolean;
	};
	document?: {
		onDidChange(handler: (d: OrcaDocument) => void): { dispose(): void };
	};
	shell: {
		/** Opens an `http:`, `https:` or `mailto:` URL in the system's browser; needs a click or key press. */
		openExternal(url: string): Promise<unknown>;
	};
}

declare const orca: OrcaFrame;

/** Names the entry in the plugin's storage that holds what the reader picked on the toolbar. */
const KEPT_KEY = 'kept';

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
 * Reads what the toolbar kept from the plugin's storage onto the page, where `kept` reads it, and
 * gives a store that writes each change back.
 */
async function keptInStorage() {
	const saved = await orca.host
		.call('storage.get', { key: KEPT_KEY })
		.catch(() => undefined);
	const value = (saved as { value?: unknown } | undefined)?.value;
	let values = (
		typeof value === 'object' && value !== null ? value : {}
	) as Record<string, string>;
	document.body.dataset.kept = JSON.stringify(values);
	return kept((m) => {
		if (m.type !== 'keep') return;
		values = { ...values, [m.key]: m.value };
		inBackground(
			orca.host.call('storage.set', { key: KEPT_KEY, value: values })
		);
	});
}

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

	let viewer: ReturnType<typeof mountViewer> | undefined;
	orca.on('theme', () => viewer?.update({ colorScheme: colorScheme() }));
	const toolbar = mountToolbar(await keptInStorage(), () => viewer);
	toolbar.showsMarkdown(markdown);

	/** Tells whether the reader chose Read all: the file reads whole from then on, as it changes too. */
	let readWhole = false;
	let docs = 0;

	async function show(d: OrcaDocument) {
		if (d.content.kind !== 'text') return;
		const doc = ++docs;
		const m: DocMessage = {
			type: 'doc',
			text: d.content.text,
			name,
			modified: 0,
			theme: '',
			language,
			savesView: false,
			webMedia: false,
			state: { kind: 'follow', uri: name }
		};
		const s = await docShown(m, readWhole);
		// A newer one came while this was read.
		if (doc !== docs || !s.doc) return;
		const next: ViewerDoc = {
			format: browserFormat(),
			// Orca's colors, which orca.css lays under the page: no built-in theme over them.
			theme: '',
			language,
			colorScheme: colorScheme(),
			// The reader installed the plugin by its name and opened the file with it.
			brand: false,
			...toolbar.chosen,
			...s.doc,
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
			viewer = mountViewer(document.getElementById('app')!, next, {
				showInSource: (_, path) => viewer?.reveal(path),
				openLink: () => Promise.resolve({ noFolder: true }),
				fillsWindow: true,
				// On the toolbar.
				opensSearch: true,
				viewStatus: toolbar.status
			});
	}

	orca.document?.onDidChange((d) => inBackground(show(d)));
}

inBackground(start());
