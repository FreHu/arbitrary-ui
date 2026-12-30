// Runs the preview webview: shows what the host sends with the viewer, in VS Code's light or dark.
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { resolvedLanguage } from '@arbitrary-ui/core/i18n/index';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { linePlace, textMark } from '@arbitrary-ui/core/infer/text-shift';
import { siteOf } from '@arbitrary-ui/core/infer/values/links';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { routedEdits } from '@arbitrary-ui/core/input/sidecar-options';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { mountOwnViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import type { TextChange, ViewerDoc } from '@arbitrary-ui/viewer/types';
import type { WebMedia } from '@arbitrary-ui/viewer/render/context';
import type {
	DocMessage,
	FilesMessage,
	LinkAnswer,
	PanelState,
	RuntimeMessage,
	ToWebview
} from '../protocol';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import {
	fieldsOpen,
	onTyped,
	unwrittenText,
	writeTyped
} from '@arbitrary-ui/viewer/render/open-fields';
import { useSaver, type Saved } from '@arbitrary-ui/viewer/render/download';
import { builtInTheme } from '@arbitrary-ui/viewer/themes/index';
import { browserFormat } from '@arbitrary-ui/viewer/settings.svelte.ts';
import { keepFocusAcrossVisits } from './keep-focus';
import { kept } from '@arbitrary-ui/viewer/preview-page/kept';
import {
	docShown,
	type DocShown
} from '@arbitrary-ui/viewer/preview-page/doc-shown';
import type { TextFile } from '@arbitrary-ui/viewer/export/export-document';
import { mountToolbar } from '@arbitrary-ui/viewer/preview-page/toolbar';
import { exportsThrough } from './exports';
import { comparedFile, filesShown, type FilesShown } from './files-shown';
import { host, logToHost } from './host';
import { Questions } from './questions';
import '@arbitrary-ui/shipped/preview-page.css';
import './install';

keepFocusAcrossVisits();

/** Reads light or dark from the class VS Code's theme marks the body with: `vscode-light`, `vscode-dark`, `vscode-high-contrast`… */
const colorScheme = (): 'light' | 'dark' =>
	document.body.classList.contains('vscode-light')
	|| document.body.classList.contains('vscode-high-contrast-light')
		? 'light'
		: 'dark';

let viewer: ReturnType<typeof mountOwnViewer> | undefined;

/**
 * Selects the range an Alt+click points at: in the one file's text, or for a comparison, in one of its
 * files. A file read from its bytes (an image, a sound) has no text to select it in: the value is
 * revealed in the preview instead, where a view may show it (a frame in the filmstrip).
 */
let showInSource: (range: TextRange | undefined, path: Path) => void = () => {};

new MutationObserver(() =>
	viewer?.update({ colorScheme: colorScheme() })
).observe(document.body, { attributes: true, attributeFilter: ['class'] });

const mediaAsked = new Questions<boolean>();

/**
 * Gives the sites media load from without asking, kept in the extension's settings. The rest ask in
 * a VS Code dialog (`askWebMedia`), which keeps what the reader allows: nothing in the preview can.
 */
function webMedia(sites: string[]): WebMedia {
	return {
		sites,
		ask: (url, onPage) =>
			mediaAsked.ask((id) => {
				logToHost(`asks whether media from ${siteOf(url) ?? url} may load`);
				host.postMessage({ type: 'askWebMedia', id, url, onPage });
			})
	};
}

const settings = (m: {
	language: string;
	theme: string;
	webMediaSites: string[];
}) => ({
	format: browserFormat(),
	theme: builtInTheme(m.theme)?.css ?? '',
	language: m.language,
	webMedia: webMedia(m.webMediaSites),
	colorScheme: colorScheme(),
	...toolbar.chosen
});

/** Reads what previews kept from the body, where the extension puts it (`keptOf`). */
function keptOnBody(): unknown {
	try {
		return JSON.parse(document.body.dataset.kept ?? '{}');
	} catch {
		// Unknown: nothing picked here is saved over it.
		return undefined;
	}
}

// The extension keeps it, as a webview's own storage may be cleared.
const store = kept(keptOnBody(), (key, value) =>
	host.postMessage({ type: 'keep', key, value })
);
const runtimeAsked = new Questions<RuntimeMessage['code']>();
const toolbar = mountToolbar(store, () => viewer, {
	log: logToHost,
	exports: exportsThrough({
		runtime: async () => {
			const code = await runtimeAsked.ask((id) =>
				host.postMessage({ type: 'readRuntime', id })
			);
			if ('problem' in code) throw new Error(code.problem);
			return code;
		},
		list: () => filesBeside(true),
		read: (path) => localFile(path)
	})
});

/** Says files are compared: there is no one text to change. */
let comparing = false;

/** Holds the files the viewer shows, as named in the panel's state. */
let showing = '';

/**
 * Shows `doc`, read from the files `of` names. Other files get a viewer of their own: what the
 * reader chose on the last one's page (Show them, a table's sort) stays with it.
 */
function show(doc: ViewerDoc, of: PanelState) {
	const markdownShown = isMarkdownName(doc.name ?? '');
	toolbar.showsMarkdown(markdownShown);
	if (markdownShown) doc = { ...doc, view: 'preview' };
	// The document's language is VS Code's; the words may fall back to English when it has no catalog.
	document.documentElement.lang = resolvedLanguage(doc.language, doc.catalogs);
	const files = stringify(of);
	if (files !== showing) {
		logToHost(
			`${viewer ? 'new viewer for' : 'viewer for'} ${doc.name ?? 'unnamed text'}`
		);
		if (viewer) inBackground(viewer.destroy());
		viewer = undefined;
		showing = files;
	}
	if (viewer) viewer.update(doc);
	else
		viewer = mountOwnViewer(document.getElementById('app')!, doc, {
			showInSource: (range, path) => showInSource(range, path),
			localFile,
			filesBeside: () => filesBeside(),
			openLink,
			fillsWindow: true,
			// On the toolbar.
			opensSearch: true,
			viewStatus: toolbar.status,
			canEdit: (on, why) => {
				logToHost(`values can be changed: ${on}`);
				toolbar.canEdit(on, comparing ? 'comparison' : why);
			}
		});
}

const writesAsked = new Questions<string | undefined>();

/** Holds how many characters around a change the host checks where it reads no more of the file. */
const BESIDE = 200;

/** Gives `i`, or the place before it where it would cut an emoji in two: half of one is in no file. */
const wholeAt = (text: string, i: number) =>
	/[\uDC00-\uDFFF]/.test(text.charAt(i)) ? i - 1 : i;

/**
 * Tells whether the preview has the keyboard. A field left for another part of VS Code loses it first, while the
 * document still counts as focused.
 */
const hasKeyboard = () =>
	document.hasFocus()
	&& document.activeElement !== null
	&& document.activeElement !== document.body;

/** Asks the host to change the shown file's text (see ToHost's `writeText`) and waits for what became of it. */
function writeText(change: TextChange): Promise<string | undefined> {
	const { start, end, text, was, of, live, over } = change;
	if (live) unsettled = true;
	return writesAsked.ask((id) =>
		host.postMessage({
			type: 'writeText',
			id,
			start,
			end,
			from: linePlace(of, start),
			to: linePlace(of, end),
			text,
			was,
			mark: textMark(of),
			beside: [
				of.slice(wholeAt(of, Math.max(0, start - BESIDE)), start),
				of.slice(end, wholeAt(of, end + BESIDE))
			],
			live,
			over,
			focused: hasKeyboard()
		})
	);
}

/** Says the host has yet to give the page what was typed in a field (`settled`). */
let unsettled = false;
function settled() {
	unsettled = false;
	host.postMessage({ type: 'settled' });
}
/** Sets how long (ms) a field that went without a word, its view gone, may be drawn anew before it counts as done. */
const GONE = 1000;
onTyped(() => {
	if (!unsettled || fieldsOpen()) return;
	setTimeout(() => {
		if (unsettled && !fieldsOpen()) settled();
	}, GONE);
});

/** Holds what the host was last told is typed in an open field. */
let typed: string | undefined;
onTyped(() => {
	const text = unwrittenText();
	if (text === typed) return;
	typed = text;
	host.postMessage({ type: 'typed', text });
});

const linksAsked = new Questions<LinkAnswer>();

/** Asks the host about a link (see ToHost's `openLink`) and waits for its answer. */
const askLink = (href: string, create?: boolean) =>
	linksAsked.ask((id) =>
		host.postMessage({ type: 'openLink', id, href, create })
	);

/** Opens a link in the data to a path, through the host, which makes a missing file on the reader's click. */
async function openLink(href: string): Promise<LinkOpened> {
	const r = await askLink(href);
	if (!('missing' in r)) return r;
	return {
		missing: true,
		create: r.canCreate
			? async () => {
					const made = await askLink(href, true);
					if ('opened' in made) return { made: true };
					return {
						error: ('reason' in made && made.reason) || "the file didn't open"
					};
				}
			: undefined
	};
}

/** Holds the shown file's bytes, when it was sent as bytes: what its own document names it by plays from them. */
let shown: { name: string; bytes: Uint8Array<ArrayBuffer> } | undefined;
const filesAsked = new Questions<Blob | undefined>();

/** Reads, through the host, a file the data names (`clips/intro.mp3`, or a sound file's own name). */
function localFile(path: string): Promise<Blob | undefined> {
	if (shown && path === shown.name)
		return Promise.resolve(new Blob([shown.bytes]));
	return filesAsked.ask((id) =>
		host.postMessage({ type: 'readBeside', id, path })
	);
}

const listingsAsked = new Questions<string[]>();

/** Lists, through the host, the files beside the shown one the viewer reads, for `/embed` to offer, or `every` one. */
const filesBeside = (every?: boolean) =>
	listingsAsked.ask((id) =>
		host.postMessage({ type: 'listBeside', id, every })
	);

const savesAsked = new Questions<Saved>();

// Through the extension, whose save dialog opens beside the data, on the machine that holds it.
useSaver(async (name, data) => {
	const bytes = new Uint8Array(await data.arrayBuffer());
	return savesAsked.ask((id) =>
		host.postMessage({ type: 'saveFile', id, name, bytes })
	);
});

/** Names the file the reader chose Read all for: it reads whole from then on, as it changes too. */
let readWhole: string | undefined;

let docs = 0;

/** Remembers the shown text file as last read from disk. */
let readAs: { name: string; file: TextFile } | undefined;

/** Holds the last document's reading: a heading for it waits until it shows. */
let reading: Promise<unknown> = Promise.resolve();

window.addEventListener('message', (e: MessageEvent<ToWebview>) => {
	const work = receive(e.data);
	if (e.data.type === 'doc' || e.data.type === 'files')
		reading = work.catch(() => {});
	inBackground(work);
});

async function receive(m: ToWebview) {
	if (m.type === 'kept') {
		store.replace(m.values);
		toolbar.reload();
		return;
	}
	if (m.type === 'whatsNew') {
		logToHost(`shows what's new since ${m.since}`);
		const { showWhatsNew } = await import('./whats-new');
		showWhatsNew(m.since, m.version);
		return;
	}
	if (m.type === 'textWritten') {
		writesAsked.answer(m.id, m.problem);
		return;
	}
	if (m.type === 'writeTyped') {
		const done = await writeTyped({ stay: true });
		host.postMessage({ type: 'typedWritten', id: m.id, done });
		return;
	}
	if (m.type === 'runtime') {
		runtimeAsked.answer(m.id, m.code);
		return;
	}
	if (m.type === 'fileSaved') {
		savesAsked.answer(m.id, m.saved);
		return;
	}
	if (m.type === 'linkOpened') {
		linksAsked.answer(m.id, m.result);
		return;
	}
	if (m.type === 'webMediaAnswer') {
		mediaAsked.answer(m.id, m.load);
		return;
	}
	if (m.type === 'heading') {
		await reading;
		viewer?.heading(m.fragment);
		return;
	}
	if (m.type === 'cursor') {
		viewer?.revealAt(m.offset);
		return;
	}
	if (m.type === 'beside') {
		filesAsked.answer(m.id, m.bytes && new Blob([m.bytes]));
		return;
	}
	if (m.type === 'filesBeside') {
		listingsAsked.answer(m.id, m.files);
		return;
	}
	host.setState(m.state);
	if (m.type === 'doc') {
		const doc = ++docs;
		shown =
			typeof m.text === 'string' ? undefined : { name: m.name, bytes: m.text };
		const s = await docShown(
			{ name: m.name, text: m.text, modified: m.modified },
			m,
			m.language,
			readWhole === m.name
		);
		// A newer one came while this was read.
		if (doc !== docs) return;
		// Unsaved text comes without the file's encoding, which a zip keeps.
		if (s.doc && typeof m.text === 'string' && readAs?.name === m.name)
			s.doc.textFile = readAs.file;
		else readAs = s.doc?.textFile && { name: m.name, file: s.doc.textFile };
		showShown(s, m, () => {
			readWhole = m.name;
			inBackground(receive(m));
		});
	} else if (m.type === 'files')
		showShown(
			filesShown(m, (f) => comparedFile(f, localFile, m.language)),
			m
		);
}

/**
 * Tells the host what `s` says and shows its document, if it has one. `readWhole` reads the same
 * message again, the file whole this time.
 */
function showShown(
	s: DocShown | FilesShown,
	m: DocMessage | FilesMessage,
	readWhole?: () => void
) {
	if (s.unreadable) {
		host.postMessage({ type: 'unreadable', file: s.unreadable });
		return;
	}
	if ('skipped' in s && s.skipped.length)
		host.postMessage({ type: 'skipped', files: s.skipped });
	host.postMessage({ type: 'problems', files: s.problems });
	// One file, shown from its text: a comparison has several, a file from Git none to write. The
	// viewer says whether its values can be changed (ViewerHost's canEdit), by the format it reads.
	comparing = m.type === 'files';
	const writable = m.type === 'doc' && !m.readOnly && s.doc.value === undefined;
	showInSource = (range, path) => {
		const to = s.sourceOf(range, path);
		if (to && 'reveal' in to) viewer?.reveal(to.reveal);
		else if (to) host.postMessage({ type: 'showInSource', ...to });
	};
	show(
		{
			...settings(m),
			...s.doc,
			...(s.doc.schemaFrom && {
				schemaFrom: {
					...s.doc.schemaFrom,
					load: (url) => host.postMessage({ type: 'loadSchema', url })
				}
			}),
			savesView: m.savesView ?? false,
			...(readWhole && { readWhole }),
			// Set either way: the viewer keeps what an update leaves out, the document before's.
			writeText: writable ? writeText : undefined,
			savesOver: m.type === 'doc' && m.savesOver,
			asTyped: m.type === 'doc' && m.asTyped ? { settled } : undefined,
			renamed: writable
				? (r) =>
						host.postMessage({
							type: 'renamed',
							// A plain copy: a table's path may be a proxy, which a message can't carry.
							renamed:
								r.kind === 'column' ? { ...r, table: [...r.table] } : { ...r }
						})
				: undefined,
			openAui: (f) =>
				host.postMessage({ type: 'openAui', file: f.file, entry: f.entry }),
			// The host writes into the aui file or the rules file, or asks which one keeps them; an
			// option a folder file's `files` entry set goes back into that entry.
			saveView: (edits, always) => {
				const routed = s.sources
					? routedEdits(edits, s.sources)
					: { own: edits, folders: new Map<string, AuiEdit[]>() };
				host.postMessage({
					type: 'saveView',
					edits: routed.own,
					always,
					folders: [...routed.folders].map(([path, into]) => ({
						path,
						edits: into
					}))
				});
			}
		},
		m.state
	);
}

host.postMessage({ type: 'ready' });
