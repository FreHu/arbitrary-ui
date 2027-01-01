// Runs the page a chat shows a data file in (MCP Apps): the viewer, its toolbar, and the changes not saved yet.
// The file comes from `arbitrary-ui mcp`, through the chat app.
import { urlFragment } from '@arbitrary-ui/core/input/folder-path';
import { loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { kept } from '@arbitrary-ui/viewer/preview-page/kept';
import { PreviewPage } from '@arbitrary-ui/viewer/preview-page/page';
import { useSaver } from '@arbitrary-ui/viewer/render/download';
import { EDITING_KEY } from '@arbitrary-ui/viewer/render/edit-mode.svelte.ts';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { TextChange } from '@arbitrary-ui/viewer/types';
import '@arbitrary-ui/shipped/install';
import '@arbitrary-ui/shipped/preview-page.css';
import './chat.css';
import { ChatFile } from './chat-file.svelte.ts';
import { FullScreen } from './full-screen.svelte.ts';
import { Host } from './host';
import { NamedFiles } from './named-files.svelte.ts';
import { WITH_ANSWER, type FirstPart } from './protocol';
import Unsaved from './Unsaved.svelte';

/** Finds the view in what the tool answered: a Claude chat in Orca gives the page that text alone. */
const VIEW = /\(view ([0-9a-f-]{36})\)/;

let language = navigator.language;
let theme: 'light' | 'dark' = 'dark';
let page: PreviewPage | undefined;
/** Names the view shown last, and the version of its file. */
let shownView = '';
let shown: string | undefined;

const host = new Host({
	context(c) {
		if (c.theme) {
			({ theme } = c);
			document.documentElement.dataset.colorScheme = theme;
			page?.recolored();
		}
		if (c.locale) language = c.locale;
	},
	filled: (on) => (fullScreen.filled = on),
	opened(text, meta) {
		const view = VIEW.exec(text)?.[1];
		if (view)
			inBackground(file.open(view, meta[WITH_ANSWER] as FirstPart | undefined));
		// The tool refused, and says why.
		else file.trouble = { kind: 'notRead', error: text };
	}
});
const file = new ChatFile(host, show);
const named = new NamedFiles(file.reader);
const fullScreen = new FullScreen((on) => inBackground(host.fill(on)));

async function writeText(c: TextChange): Promise<string | undefined> {
	const why = await file.change(c);
	if (why === 'saving') return t('chat.busy');
	return why && t('table.editStale');
}

/** Holds how far down each view left by a link was. */
const scrolled = new Map<string, number>();

/** Opens the file a link in the document leads to, at the heading it names. */
async function openLink(href: string): Promise<LinkOpened> {
	const { view } = file.reader;
	const top = scrollY;
	if (!(await page!.viewer!.finishEdit()))
		return { failed: true, reason: t('chat.linkUnsaved') };
	const answer = await file.follow(href);
	if (!('opened' in answer)) return answer;
	if (view !== file.reader.view) {
		scrolled.set(view, top);
		scrollTo(0, 0);
	}
	const fragment = urlFragment(href);
	if (fragment) page!.viewer?.heading(fragment);
	return answer;
}

async function back() {
	if ((await page?.viewer?.finishEdit()) === false) return;
	await file.back();
	const top = scrolled.get(file.reader.view) ?? 0;
	requestAnimationFrame(() => scrollTo(0, top));
}

async function show() {
	const { view } = file.reader;
	if (view !== shownView) {
		if (shownView) named.leave(shownView);
		shownView = view;
	}
	const { name, content, version } = file.file!;
	if (version !== shown) named.forget();
	shown = version;
	const isText = typeof content === 'string';
	const read = await page!.read(
		view,
		{ name, text: isText ? file.draft : content },
		file.beside,
		language
	);
	if (!read) return;
	if (!read.doc) {
		file.trouble = { kind: 'notRead', error: read.unreadable.error };
		return;
	}
	page!.show({
		id: view,
		shown: read,
		language,
		theme: '',
		webMedia: { sites: [], blocked: true },
		again: () => inBackground(show()),
		edits: isText
			? {
					write: writeText,
					renamed: (r, line) => inBackground(file.renamed(r, line)),
					savesOver: false,
					asTyped: undefined
				}
			: undefined,
		saveView: undefined,
		savesView: undefined,
		openAui: undefined
	});
}

/** Reads a file the document names: the file shown itself, where its document is made from its bytes. */
function localFile(asked: string): Promise<Blob | undefined> {
	const { name, path, content } = file.file!;
	return (asked === name || asked === path) && typeof content !== 'string'
		? Promise.resolve(new Blob([content]))
		: named.read(asked);
}

/** Has the viewer take a change back or make it again: its own keys reach it only while the page has the keyboard. */
const step = (shiftKey: boolean) => () =>
	void dispatchEvent(
		new KeyboardEvent('keydown', {
			key: 'z',
			ctrlKey: true,
			shiftKey,
			cancelable: true
		})
	);

async function start() {
	await host.start(async () => {
		await loadLanguage(language);
		useLanguage(language);
		useSaver(host.saver);
		// Each view opens for reading. Turning Edit off saves what was changed.
		const settings = kept({ [EDITING_KEY]: 'off' }, (key, value) => {
			if (key !== EDITING_KEY) return;
			file.editing = value === 'on';
			if (!file.editing) inBackground(file.save());
		});
		page = new PreviewPage(
			settings,
			{
				colorScheme: () => theme,
				localFile,
				filesBeside: undefined,
				// Each look at another file may ask the reader first.
				linkPlaces: undefined,
				openLink,
				schemas: 'beside',
				showInSource: undefined,
				save() {
					if (file.editing) inBackground(file.save());
				},
				problems: 'page',
				canEdit(on, why) {
					file.changeable = on;
					return why;
				},
				// The frame grows with the page.
				fillsWindow: false
			},
			{
				tools: fullScreen,
				before: {
					component: Unsaved,
					props: {
						file,
						named,
						onback: () => inBackground(back()),
						async onsave() {
							if (await page?.viewer?.finishEdit()) await file.save();
						},
						onundo: step(false),
						onredo: step(true)
					}
				}
			}
		);
	});
	// A click in the chat takes what is typed, as a click beside the field does.
	addEventListener('blur', () => {
		const viewer = page?.viewer;
		if (viewer) inBackground(viewer.finishEdit());
	});
	const refresh = () => {
		if (!document.hidden) inBackground(file.refresh());
	};
	addEventListener('focus', refresh);
	document.addEventListener('visibilitychange', refresh);
}

inBackground(start());
