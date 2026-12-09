// Runs the preview webview: shows what the host sends with the viewer, in VS Code's light or dark.
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { resolvedLanguage } from '@arbitrary-ui/core/i18n/index';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import { isMarkdownName } from '@arbitrary-ui/core/infer/markdown';
import { mountViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import type { WebMedia } from '@arbitrary-ui/viewer/render/context';
import type {
	DocMessage,
	FilesMessage,
	LinkAnswer,
	PanelState,
	ToHost,
	ToWebview
} from '../protocol';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import { builtInTheme } from '@arbitrary-ui/viewer/themes/index';
import { flushSync, mount } from 'svelte';
import { oneOf } from '@arbitrary-ui/core/input/storage';
import { DOCUMENT_VIEWS, VIEW_KEY } from '@arbitrary-ui/viewer/render/views';
import {
	browserFormat,
	DisplaySettings
} from '@arbitrary-ui/viewer/settings.svelte.ts';
import { keepFocusAcrossVisits } from './keep-focus';
import { kept } from './kept';
import { docShown, filesShown, type Shown } from './message-shown';
import Toolbar from './Toolbar.svelte';
import './webview.css';
import '@arbitrary-ui/shipped/install';

declare function acquireVsCodeApi(): {
	postMessage(message: ToHost): void;
	setState(state: PanelState): void;
};

const host = acquireVsCodeApi();
keepFocusAcrossVisits();

/** Reads light or dark from the class VS Code's theme marks the body with: `vscode-light`, `vscode-dark`, `vscode-high-contrast`… */
const colorScheme = (): 'light' | 'dark' =>
	document.body.classList.contains('vscode-light')
	|| document.body.classList.contains('vscode-high-contrast-light')
		? 'light'
		: 'dark';

let viewer: ReturnType<typeof mountViewer> | undefined;

/**
 * Selects the range an Alt+click points at: in the one file's text, or for a comparison, in one of its
 * files. A file read from its bytes (an image, a sound) has no text to select it in: the value is
 * revealed in the preview instead, where a view may show it (a frame in the filmstrip).
 */
let showInSource: (range: TextRange | undefined, path: Path) => void = () => {};

new MutationObserver(() =>
	viewer?.update({ colorScheme: colorScheme() })
).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/**
 * Gives the reader's choice to load media from the web, which the extension keeps in its
 * setting. "Always" turns the setting on; this preview loads them at once, the others once the
 * setting's change reaches them.
 */
function webMedia(on: boolean): WebMedia {
	return {
		on,
		turnOn() {
			host.postMessage({ type: 'loadWebMedia' });
			viewer?.update({ webMedia: webMedia(true) });
		}
	};
}

/** Holds what the reader picked on the toolbar: every document shows with it. */
let chosen: Partial<ViewerDoc> = {};

const settings = (m: {
	language: string;
	theme: string;
	webMedia: boolean;
}) => ({
	format: browserFormat(),
	theme: builtInTheme(m.theme)?.css ?? '',
	language: m.language,
	webMedia: webMedia(m.webMedia),
	colorScheme: colorScheme(),
	// The reader installed the extension by its name and opened this from its command.
	brand: false as const,
	...chosen
});

const store = kept((m) => host.postMessage(m));
const display = new DisplaySettings(store);
/** Tells whether the file shown is markdown: its page only, whatever view the reader keeps for the others. */
let markdownShown = false;
const toolbar = mount(Toolbar, {
	target: document.body.insertBefore(
		document.createElement('div'),
		document.getElementById('app')
	),
	props: {
		view: oneOf(store.load(VIEW_KEY), DOCUMENT_VIEWS, 'preview'),
		settings: display,
		kept: store,
		onchange(changes: Partial<ViewerDoc>) {
			chosen = { ...chosen, ...changes };
			viewer?.update(markdownShown ? { ...changes, view: 'preview' } : changes);
		},
		onsearch: () => viewer?.search()
	}
});
// Its picks are in before the first document shows.
flushSync();

/** Holds the files the viewer shows, as named in the panel's state. */
let showing = '';

/**
 * Shows `doc`, read from the files `of` names. Other files get a viewer of their own: what the
 * reader chose on the last one's page (Show them, a table's sort) stays with it.
 */
function show(doc: ViewerDoc, of: PanelState) {
	markdownShown = isMarkdownName(doc.name ?? '');
	toolbar.showsMarkdown(markdownShown);
	if (markdownShown) doc = { ...doc, view: 'preview' };
	// The document's language is VS Code's; the words may fall back to English when it has no catalog.
	document.documentElement.lang = resolvedLanguage(doc.language, doc.catalogs);
	const files = JSON.stringify(of);
	if (files !== showing) {
		if (viewer) inBackground(viewer.destroy());
		viewer = undefined;
		showing = files;
	}
	if (viewer) viewer.update(doc);
	else
		viewer = mountViewer(document.getElementById('app')!, doc, {
			showInSource: (range, path) => showInSource(range, path),
			localFile,
			openLink,
			fillsWindow: true,
			// On the toolbar.
			opensSearch: true
		});
}

let linksAsked = 0;
const linkAnswers = new Map<number, (r: LinkAnswer) => void>();

/** Asks the host about a link (see ToHost's `openLink`) and waits for its answer. */
function askLink(href: string, create?: boolean): Promise<LinkAnswer> {
	return new Promise((answer) => {
		const id = ++linksAsked;
		linkAnswers.set(id, answer);
		host.postMessage({
			type: 'openLink',
			id,
			href,
			create
		});
	});
}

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
let asked = 0;
const answers = new Map<number, (b: Blob | undefined) => void>();

/** Reads, through the host, a file the data names (`clips/intro.mp3`, or a sound file's own name). */
function localFile(path: string): Promise<Blob | undefined> {
	if (shown && path === shown.name)
		return Promise.resolve(new Blob([shown.bytes]));
	return new Promise((answer) => {
		const id = ++asked;
		answers.set(id, answer);
		host.postMessage({
			type: 'readBeside',
			id,
			path
		});
	});
}

/** Names the file the reader chose Read all for: it reads whole from then on, as it changes too. */
let readWhole: string | undefined;

let docs = 0;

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
		display.load();
		return;
	}
	if (m.type === 'linkOpened') {
		linkAnswers.get(m.id)?.(m.result);
		linkAnswers.delete(m.id);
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
		answers.get(m.id)?.(m.bytes && new Blob([m.bytes]));
		answers.delete(m.id);
		return;
	}
	host.setState(m.state);
	if (m.type === 'doc') {
		const doc = ++docs;
		shown =
			typeof m.text === 'string' ? undefined : { name: m.name, bytes: m.text };
		const s = await docShown(m, readWhole === m.name);
		// A newer one came while this was read.
		if (doc !== docs) return;
		showShown(s, m, () => {
			readWhole = m.name;
			inBackground(receive(m));
		});
	} else if (m.type === 'files') showShown(filesShown(m), m);
}

/**
 * Tells the host what `s` says and shows its document, if it has one. `readWhole` reads the same
 * message again, the file whole this time.
 */
function showShown(
	s: Shown,
	m: DocMessage | FilesMessage,
	readWhole?: () => void
) {
	for (const reply of s.replies) host.postMessage(reply);
	if (!s.doc) return;
	showInSource = (range, path) => {
		const to = s.sourceOf(range, path);
		if (to && 'reveal' in to) viewer?.reveal(to.reveal);
		else if (to) host.postMessage(to);
	};
	show(
		{
			...settings(m),
			...s.doc,
			...(readWhole && { readWhole }),
			// The host writes into the aui file or the rules file, or asks which one keeps them.
			saveView: (edits, always) =>
				host.postMessage({ type: 'saveView', edits, always })
		},
		m.state
	);
}

host.postMessage({ type: 'ready' });
