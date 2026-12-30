// Runs the page a chat shows a data file in (MCP Apps): the viewer, its toolbar, and the changes not saved yet.
// The file comes from `arbitrary-ui mcp`, through the chat app.
import { loadLanguage, resolvedLanguage } from '@arbitrary-ui/core/i18n/index';
import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { mountOwnViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import { docShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import { kept } from '@arbitrary-ui/viewer/preview-page/kept';
import {
	mountToolbar,
	type MountedToolbar
} from '@arbitrary-ui/viewer/preview-page/toolbar';
import { useSaver } from '@arbitrary-ui/viewer/render/download';
import { EDITING_KEY } from '@arbitrary-ui/viewer/render/edit-mode.svelte.ts';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { browserFormat } from '@arbitrary-ui/viewer/settings.svelte.ts';
import type { TextChange, ViewerDoc } from '@arbitrary-ui/viewer/types';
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

const app = document.getElementById('app')!;
let language = navigator.language;
let theme: 'light' | 'dark' = 'dark';
let viewer: ReturnType<typeof mountOwnViewer> | undefined;
let toolbar: MountedToolbar;
/** Names the version of the file shown last. */
let shown: string | undefined;
/** Tells whether the reader chose Read all. */
let whole = false;

const host = new Host({
	context(c) {
		if (c.theme) {
			({ theme } = c);
			document.documentElement.dataset.colorScheme = theme;
			viewer?.update({ colorScheme: theme });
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

async function show() {
	const { name, path, content, beside, version } = file.file!;
	if (version !== shown) named.forget();
	shown = version;
	const isText = typeof content === 'string';
	const s = await docShown(
		{ name, text: isText ? file.draft : content },
		beside,
		language,
		whole
	);
	if (!s.doc) {
		file.trouble = { kind: 'notRead', error: s.unreadable.error };
		return;
	}
	const doc: ViewerDoc = {
		format: browserFormat(),
		theme: '',
		language,
		colorScheme: theme,
		...toolbar.chosen,
		...s.doc,
		webMedia: { sites: [], blocked: true },
		// Set either way: the viewer keeps what an update leaves out.
		writeText: isText ? writeText : undefined,
		readWhole: () => {
			whole = true;
			inBackground(show());
		}
	};
	if (viewer) return viewer.update(doc);
	document.documentElement.lang = resolvedLanguage(language, doc.catalogs);
	viewer = mountOwnViewer(app, doc, {
		localFile: (asked) =>
			(asked === name || asked === path) && !isText
				? Promise.resolve(new Blob([content]))
				: named.read(asked),
		openLink: () => Promise.resolve({ noFiles: true }),
		viewStatus: toolbar.status,
		canEdit(on, why) {
			file.changeable = on;
			toolbar.canEdit(on, why);
		}
	});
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
		toolbar = mountToolbar(settings, () => viewer, {
			tools: fullScreen,
			before: {
				component: Unsaved,
				props: { file, named, onundo: step(false), onredo: step(true) }
			}
		});
	});
	// A click in the chat takes what is typed, as a click beside the field does.
	addEventListener('blur', () => {
		if (viewer) inBackground(viewer.finishEdit());
	});
	const refresh = () => {
		if (!document.hidden) inBackground(file.refresh());
	};
	addEventListener('focus', refresh);
	document.addEventListener('visibilitychange', refresh);
}

inBackground(start());
