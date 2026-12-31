// Runs the extension host's side: opens previews, sends them the files they show as those are saved,
// and selects in the editor what a preview points at (Alt+click). Two kinds:
// - the preview: like the Markdown preview there is one, and it follows whichever data file is
//   active, with its sidecars (options, CSS);
// - a comparison: several files picked in the Explorer, or a folder's, combined into one
//   document (see combineFiles); one panel per set of files.
import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
import {
	plainLineEnds,
	textMark,
	type LinePlace
} from '@arbitrary-ui/core/infer/text-shift';
import { messageOf, reasonOf } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	comparisonAuiName,
	companionName,
	dataStem,
	folderAuiPath,
	isDataFile,
	isAuiFile,
	dataFilesAmong,
	isSchemaName,
	isSchemaOfAnother,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import {
	editAui,
	entryOffset,
	auiUneditable,
	type AuiEdit
} from '@arbitrary-ui/core/infer/aui-edit';
import {
	renamedInAui,
	type Renamed
} from '@arbitrary-ui/core/infer/aui-rename';
import {
	namedSchema,
	SCHEMA_WITHIN
} from '@arbitrary-ui/core/input/named-schema';
import { inFolder, readInFolder } from '@arbitrary-ui/core/input/folder-path';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import { followLink } from '@arbitrary-ui/core/input/follow-link';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { decodeBytes, decodeStart } from '@arbitrary-ui/core/input/text-in';
import { distinctNames } from '@arbitrary-ui/core/infer/distinct-names';
import { namesApart } from '@arbitrary-ui/core/input/open-together';
import {
	encodeForSave,
	escapesOf,
	escapeUnfit,
	saveFormat
} from '@arbitrary-ui/core/input/fit-encoding';
import { writeInPlace } from '@arbitrary-ui/node/write-in-place';
import { filesBelow } from '@arbitrary-ui/core/input/files-below';
import { MAX_EXPORTED } from '@arbitrary-ui/core/input/walk-below';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import {
	readBeside,
	readFolderAui,
	type FolderAui,
	type FolderReader
} from '@arbitrary-ui/core/input/read-beside';
import {
	checkWhatsNew,
	whatsNewAfter
} from '@arbitrary-ui/core/changelog/whats-new';
// Which files are data, and their names' stems: the plugins' file types count.
import './install-core';
import { pickedToCompare } from './compared-files';
import { SITE } from '@arbitrary-ui/core/site';
import * as vscode from 'vscode';
import { webviewCsp } from './csp';
import { askWebMedia, askWebSchema, webMediaSites } from './web-media';
import { fetchSchema } from '@arbitrary-ui/node/fetch-schema';
import { KeptSchemas } from '@arbitrary-ui/node/kept-schemas';
import { SCHEMA_DOWNLOAD, schemaRules } from './schema-sites';
import { WebSchemas } from './web-schemas';
import {
	exists,
	fileName,
	fileText,
	openAsRead,
	replaceText,
	writeDifference,
	same,
	unsavedText
} from './files';
import { holdsIn } from './encodings';
import { pickRulesFile, rememberRules, rememberedRules } from './rules-file';
import { ruleEdits } from '@arbitrary-ui/core/input/rules-files';
import { offerSaved, saveFile } from './save-file';
import { writeDataSchema } from './schema-command';
import { writeSharedSchema } from './shared-schema-command';
import { colorColumns } from './column-colors';
import { log, startLog } from './log';
import {
	isPanelState,
	KEPT_STATE,
	SEEN_VERSION,
	type LinkAnswer,
	type ToHost,
	type ToWebview
} from './protocol';

/** Delays the send, since a save arrives as an event and as a watcher change: one send for both. */
const SEND_DELAY_MS = 150;
/**
 * Caps the wait between a change and its send while changes keep coming: a log written to
 * faster than SEND_DELAY_MS would never go quiet, and the preview would stand still until it did.
 */
const SEND_MAX_WAIT_MS = 1000;

/** The cursor comes to rest before the preview follows it: no scrolling at every keystroke. */
const CURSOR_DELAY_MS = 200;

/** Holds every preview's view type; package.json's onWebviewPanel activation names it too. */
const VIEW_TYPE = 'arbitraryUi.preview';

/**
 * Names the editor for files read from their bytes (a sound file): a choice in "Reopen Editor With",
 * never the default unless the reader makes it one. package.json's customEditors names it.
 */
const EDITOR_TYPE = 'arbitraryUi.file';

/**
 * Names the editor for markdown, CSV and TSV, offered as EDITOR_TYPE is. It holds the file's text as
 * VS Code's own editors do: a value changed in it leaves the tab unsaved, and Ctrl+S, Revert and
 * undo are VS Code's. package.json's customEditors names it.
 */
const TEXT_EDITOR_TYPE = 'arbitraryUi.text';

/**
 * Names the editor that opens markdown, CSV and TSV from their bytes, as EDITOR_TYPE does a sound
 * file: a change is saved at once, as there is no text document to leave unsaved. It is there for a
 * file past VS Code's 50 MB limit, whose text VS Code gives no extension, so TEXT_EDITOR_TYPE can't
 * open it. package.json's customEditors names it.
 */
const LARGE_TEXT_EDITOR_TYPE = 'arbitraryUi.largeText';

/** Picks the editor that opens `name` in a tab of its own: the one for its bytes, or the one for its text. */
const editorTypeOf = (name: string) =>
	fileTypeOf(name)?.document ? EDITOR_TYPE : TEXT_EDITOR_TYPE;

let preview: Following | undefined;
const comparisons = new Map<string, Comparison>();
/** Holds the files opened in that editor, one per tab. */
const editors = new Set<Following>();

export function activate(context: vscode.ExtensionContext) {
	startLog(context);
	// The display settings travel with Settings Sync, as VS Code's own settings do.
	context.globalState.setKeysForSync([KEPT_STATE]);
	colorColumns(context);
	// A CSV diff's text may be what started the extension: its tab opened before anything listened.
	const active = vscode.window.tabGroups.activeTabGroup.activeTab;
	if (active) inBackground(offerForDiffs(context, active));
	/** Shows `uri` in an editor tab of ours; `holdsText`: the tab is the file's text editor. */
	const resolve = (
		uri: vscode.Uri,
		panel: vscode.WebviewPanel,
		holdsText: boolean
	) => {
		editors.add(new Following(context, uri, panel, true, holdsText));
		inBackground(offerAsDefault(context, uri));
		if (comparesAsOne(fileName(uri))) diffSides.opened(context, uri);
	};
	const editorOptions = {
		webviewOptions: { retainContextWhenHidden: true },
		supportsMultipleEditorsPerDocument: true
	};
	/** Opens a file from its bytes: a change is saved at once, nothing left unsaved. */
	const byBytes = {
		openCustomDocument: (uri) => ({ uri, dispose: () => {} }),
		resolveCustomEditor: (document, panel) =>
			resolve(document.uri, panel, false)
	} satisfies vscode.CustomReadonlyEditorProvider;
	context.subscriptions.push(
		vscode.workspace.onWillSaveTextDocument((e) => {
			for (const p of editors) {
				const written = p.beforeSave(e.document, e.reason);
				if (written) e.waitUntil(written);
			}
		}),
		vscode.window.registerCustomEditorProvider(
			EDITOR_TYPE,
			byBytes,
			editorOptions
		),
		vscode.window.registerCustomEditorProvider(
			LARGE_TEXT_EDITOR_TYPE,
			byBytes,
			editorOptions
		),
		vscode.window.registerCustomEditorProvider(
			TEXT_EDITOR_TYPE,
			{
				resolveCustomTextEditor: (document, panel) =>
					resolve(document.uri, panel, true)
			} satisfies vscode.CustomTextEditorProvider,
			editorOptions
		),
		vscode.commands.registerCommand(
			'arbitraryUi.openPreview',
			(uri?: vscode.Uri) => {
				uri ??= vscode.window.activeTextEditor?.document.uri;
				if (!uri) return;
				if (preview) {
					preview.follow(uri);
					preview.panel.reveal(undefined, true);
				} else preview = new Following(context, uri);
			}
		),
		vscode.commands.registerCommand(
			'arbitraryUi.compare',
			(uri?: vscode.Uri, uris?: vscode.Uri[]) => {
				const picked = uris ?? (uri ? [uri] : []);
				const names = picked.map(fileName);
				// Two markdown files: the preview compares data, not text, so VS Code's own diff does.
				if (
					picked.length === 2
					&& names.every((n) => readerKindOf(n) === 'markdown')
				) {
					inBackground(
						vscode.commands.executeCommand(
							'vscode.diff',
							picked[0],
							picked[1],
							`${names[0]} ↔ ${names[1]}`
						)
					);
					return;
				}
				const { compared, leftOut } = pickedToCompare(names);
				const files = picked.filter((_, i) => compared[i]);
				if (leftOut.length && files.length)
					vscode.window.showInformationMessage(
						vscode.l10n.t(
							"Arbitrary UI: left out {files}, which the preview can't open.",
							{ files: leftOut.join(', ') }
						)
					);
				const apart = namesOf(files);
				const data = dataFilesAmong(
					files.map((u, i) => ({
						name: fileName(u),
						apart: apart[i],
						path: u.path
					}))
				).map((f) => ({ name: f.apart, path: f.path }));
				compare(context, files, namesApart(data).map(dataStem).join(' + '));
			}
		),
		vscode.commands.registerCommand(
			'arbitraryUi.openFolder',
			async (folder?: vscode.Uri) => {
				if (!folder) return;
				const entries = await vscode.workspace.fs.readDirectory(folder);
				const names = entries
					.filter(([, type]) => type === vscode.FileType.File)
					.map(([name]) => name);
				const files = names
					.filter((n) => isComparedFile(n, names))
					.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
					.map((n) => vscode.Uri.joinPath(folder, n));
				// A whole folder, not files picked one by one: only its data is compared.
				const data = files.some((u) => isDataFile(fileName(u)));
				compare(context, data ? files : [], fileName(folder));
			}
		),
		// From the preview's own menu, VS Code passes the panel's address: the file it shows. The
		// preview stays on the data, now checked against the schema, while the schema opens.
		// The examples live on the site, each host's own among them (Where it runs): VS Code asks before
		// it opens the browser, and the extension sends nothing itself.
		vscode.commands.registerCommand('arbitraryUi.openExamples', () =>
			vscode.env.openExternal(vscode.Uri.parse(`${SITE}app?examples`))
		),
		vscode.commands.registerCommand(
			'arbitraryUi.inferSchema',
			(uri?: vscode.Uri, uris?: unknown) => {
				// From a menu of the editor's title, the second argument is no list.
				const picked: vscode.Uri[] = Array.isArray(uris) ? uris : [];
				if (picked.length > 1) {
					const shown = preview?.uri;
					// The preview stays on what it shows while the schema opens.
					inBackground(
						writeSharedSchema(picked, () => {
							if (shown) preview?.follow(shown);
						})
					);
					return;
				}
				const fromPreview = uri?.scheme === 'webview-panel';
				const data = fromPreview
					? preview?.uri
					: (uri
						?? vscode.window.activeTextEditor?.document.uri
						?? preview?.uri);
				if (!data) return;
				const shown = preview?.shows(data);
				inBackground(
					writeDataSchema(data).then(() => {
						if (shown) preview?.follow(data);
					})
				);
			}
		),
		// The webview keeps what it shows as its state; VS Code hands that back after a restart.
		vscode.window.registerWebviewPanelSerializer(VIEW_TYPE, {
			// Files deleted meanwhile are left out; with none left the panel closes, and its group.
			// Written by whichever version ran last: anything else is no state.
			async deserializeWebviewPanel(panel, saved: unknown) {
				const state = isPanelState(saved) ? saved : undefined;
				const files = await existing(
					state?.kind === 'follow' ? [state.uri] : (state?.uris ?? [])
				);
				if (state?.kind === 'follow' && files.length && !preview)
					preview = new Following(context, files[0], panel);
				else if (state?.kind === 'compare' && files.length)
					compare(context, files, state.title, panel, state.inOrder);
				else panel.dispose();
			}
		}),
		vscode.workspace.onDidChangeConfiguration((e) => {
			if (
				!e.affectsConfiguration('arbitraryUi.theme')
				&& !e.affectsConfiguration('arbitraryUi.saveViewAutomatically')
				&& !e.affectsConfiguration('arbitraryUi.loadWebMedia')
				&& !e.affectsConfiguration('arbitraryUi.webMediaSites')
				&& !e.affectsConfiguration(SCHEMA_DOWNLOAD)
			)
				return;
			preview?.refresh();
			for (const e of editors) e.refresh();
			for (const c of comparisons.values()) c.refresh();
		}),
		vscode.workspace.onDidGrantWorkspaceTrust(() => {
			preview?.refresh();
			for (const e of editors) e.refresh();
		}),
		vscode.window.tabGroups.onDidChangeTabs((e) => {
			// A diff that replaces a preview tab comes as a changed tab, not an opened one.
			for (const tab of [...e.opened, ...e.changed])
				inBackground(offerForDiffs(context, tab));
		}),
		vscode.window.onDidChangeActiveTextEditor((editor) => {
			// Editing an options or CSS file keeps its data in the preview.
			const uri = editor?.document.uri;
			if (preview && uri && isDataFile(fileName(uri))) preview.follow(uri);
		}),
		// The file watcher sees a rename as a deletion; VS Code says where a file it renamed went.
		vscode.workspace.onDidRenameFiles((e) => {
			for (const shown of [preview, ...editors])
				for (const { oldUri, newUri } of e.files) {
					const to = shown && movedTo(shown.uri, oldUri, newUri);
					if (to) shown.follow(to);
				}
		})
	);
}

/**
 * Downloads schemas; in a UI test, from the server that stands in for the web: `https://a.example/b` is asked
 * for at `<server>a.example/b`. Only for a development or test run, never the installed extension.
 */
const schemaFetch = (
	context: vscode.ExtensionContext
): typeof fetchSchema | undefined => {
	const web = process.env.ARBITRARY_UI_WEB_STAND_IN;
	if (!web || context.extensionMode === vscode.ExtensionMode.Production)
		return undefined;
	const request = ((url: string, init: RequestInit) =>
		fetch(url.replace(/^https:\/\//, web), init)) as typeof fetch;
	return (url, allows, o) => fetchSchema(url, allows, { ...o, request });
};

/** Holds the schemas downloaded, which every preview shares. */
let schemasKept: KeptSchemas | undefined;
const keptSchemas = (context: vscode.ExtensionContext) =>
	(schemasKept ??= new KeptSchemas(
		vscode.Uri.joinPath(context.globalStorageUri, 'schemas').fsPath
	));

export function deactivate() {
	preview?.dispose();
	for (const e of editors) e.dispose();
	for (const c of comparisons.values()) c.dispose();
}

/**
 * Starts work nobody waits for, saying so if it fails: in place of `void`, which drops the failure.
 * The work catches what the reader can cause itself, so what lands here is a bug, said in English.
 */
function inBackground(work: Thenable<unknown>) {
	work.then(undefined, (e: unknown) => {
		console.error(e);
		vscode.window.showWarningMessage(
			`Arbitrary UI: background work failed: ${messageOf(e)}`
		);
	});
}

/**
 * Asks, once per kind of file and the first time one is opened in our editor: open them all with it from
 * now on? Yes writes the reader's own `workbench.editorAssociations`, as VS Code's "Configure
 * default editor" would; not now isn't asked again.
 */
const offerAsDefault = (context: vscode.ExtensionContext, uri: vscode.Uri) =>
	offerAssociation(context, uri, 'editorAssociations', (ext) =>
		vscode.l10n.t(
			'Arbitrary UI: open every {ext} file with Arbitrary UI from now on?',
			{ ext }
		)
	);

/**
 * Asks, once per kind of file and the first time VS Code shows a diff of one as text: show such
 * changes in Arbitrary UI from now on? Yes writes `workbench.diffEditorAssociations` and opens this
 * diff again, now as one comparison. VS Code's editor picker on a diff's tab doesn't offer us.
 */
async function offerForDiffs(
	context: vscode.ExtensionContext,
	tab: vscode.Tab
) {
	if (!(tab.input instanceof vscode.TabInputTextDiff)) return;
	const { original, modified } = tab.input;
	if (readerKindOf(fileName(modified)) !== 'delimited') return;
	const yes = await offerAssociation(
		context,
		modified,
		'diffEditorAssociations',
		(ext) =>
			vscode.l10n.t(
				'Arbitrary UI: show the changes to every {ext} file with Arbitrary UI from now on?',
				{ ext }
			)
	);
	if (!yes) return;
	await vscode.window.tabGroups.close(tab);
	await vscode.commands.executeCommand(
		'vscode.diff',
		original,
		modified,
		tab.label
	);
}

/** Holds the questions on screen: a tab reported again meanwhile doesn't ask a second time. */
const asking = new Set<string>();

/**
 * Asks once per kind of file whether `setting` should name our editor for it, unless it names
 * one already. Tells whether the reader said yes.
 */
async function offerAssociation(
	context: vscode.ExtensionContext,
	uri: vscode.Uri,
	setting: 'editorAssociations' | 'diffEditorAssociations',
	question: (ext: string) => string
) {
	const ext = /\.[^./]+$/.exec(fileName(uri))?.[0].toLowerCase();
	if (!ext) return false;
	const pattern = `*${ext}`;
	const asked = `${setting === 'editorAssociations' ? 'askedDefault' : 'askedDiff'}${ext}`;
	const workbench = vscode.workspace.getConfiguration('workbench');
	const associations = workbench.get<Record<string, string>>(setting) ?? {};
	if (
		associations[pattern]
		|| context.globalState.get(asked)
		|| asking.has(asked)
	)
		return false;
	asking.add(asked);
	const yes = vscode.l10n.t('Always');
	const answer = await vscode.window
		.showInformationMessage(question(ext), yes, vscode.l10n.t('Not now'))
		.then(undefined, () => undefined);
	asking.delete(asked);
	await context.globalState.update(asked, true);
	if (answer !== yes) return false;
	await workbench.update(
		setting,
		{ ...associations, [pattern]: editorTypeOf(fileName(uri)) },
		vscode.ConfigurationTarget.Global
	);
	return true;
}

/**
 * Reads the lines a link's fragment names, as GitHub writes them: `L12`, `L12-L20`; zero-based. Undefined
 * for any other fragment.
 */
function linesOf(fragment: string): { from: number; to: number } | undefined {
	const m = /^L(\d+)(?:-L?(\d+))?$/.exec(fragment);
	if (!m) return undefined;
	const from = Math.max(0, Number(m[1]) - 1);
	return { from, to: m[2] ? Math.max(from, Number(m[2]) - 1) : from };
}

/**
 * Opens a file a link names, in `column`: a file Arbitrary UI reads in its editor, as Open With…
 * opens it, at `fragment`'s heading; anything else (an image, a license, code) in VS Code's own editor
 * for it, at the lines a `#L12` fragment names.
 */
async function openLinked(
	uri: vscode.Uri,
	fragment: string | undefined,
	column: vscode.ViewColumn | undefined
) {
	const name = fileName(uri);
	const mime = fileTypeOf(name)?.mime;
	// A video goes to VS Code's own player: the webview would get the whole file as one message.
	if (
		!isDataFile(name)
		|| mime?.startsWith('image/')
		|| mime?.startsWith('video/')
	) {
		const lines = fragment ? linesOf(fragment) : undefined;
		await vscode.commands.executeCommand(
			'vscode.open',
			uri,
			lines
				? {
						viewColumn: column,
						selection: new vscode.Range(lines.from, 0, lines.to, 0)
					}
				: column
		);
		return;
	}
	await vscode.commands.executeCommand(
		'vscode.openWith',
		uri,
		editorTypeOf(name),
		column
	);
	if (!fragment) return;
	const shown = [...editors].filter((e) => e.shows(uri));
	(shown.find((e) => e.panel.active) ?? shown.at(-1))?.showHeading(fragment);
}
/** Lists a folder below `root` by its path ('' for `root`), for core's inFolder; undefined for none. */
const namesIn =
	(root: vscode.Uri) =>
	(path: string): Promise<string[] | undefined> =>
		Promise.resolve(
			vscode.workspace.fs.readDirectory(
				path ? vscode.Uri.joinPath(root, ...path.split('/')) : root
			)
		).then(
			(entries) => entries.map(([name]) => name),
			() => undefined
		);
/**
 * Gives where `uri` is after a rename of `from` to `to`, which is the file itself or a folder
 * holding it; undefined when the rename didn't move it.
 */
function movedTo(uri: vscode.Uri, from: vscode.Uri, to: vscode.Uri) {
	if (same(uri, from)) return to;
	const inside = from.with({ path: from.path.replace(/\/?$/, '/') });
	if (!uri.toString().startsWith(inside.toString())) return undefined;
	return to.with({
		path: to.path.replace(/\/?$/, '/') + uri.path.slice(inside.path.length)
	});
}

/** Tells whether a URI is a new editor's text, in no file yet (Ctrl+N). */
const isUntitled = (uri: vscode.Uri) => uri.scheme === 'untitled';

/**
 * Finds the extension a language's files take (`.md` for `markdown`): the first one listed where
 * the language is defined, the contribution that gives it names (`aliases`). Other extensions
 * only add file types to it: VS Code's own configuration-editing adds `.code-profile` to `json`,
 * ahead of `.json`. Plain text is VS Code's own, added by no extension.
 */
function languageExtension(id: string): string | undefined {
	if (id === 'plaintext') return '.txt';
	const found = vscode.extensions.all
		.flatMap(
			(ext) =>
				(
					ext.packageJSON as {
						contributes?: {
							languages?: {
								id: string;
								aliases?: string[];
								extensions?: string[];
							}[];
						};
					}
				).contributes?.languages ?? []
		)
		.filter((l) => l.id === id && l.extensions?.length);
	return (found.find((l) => l.aliases?.length) ?? found[0])?.extensions![0];
}

/**
 * Names the text the preview reads. An untitled editor's name says nothing (`Untitled-1`), so it
 * gets its language's extension (`Untitled-1.md`): Change Language Mode picks how it reads.
 */
function readName(uri: vscode.Uri): string {
	const name = fileName(uri);
	if (!isUntitled(uri)) return name;
	const id = vscode.workspace.textDocuments.find((d) =>
		same(d.uri, uri)
	)?.languageId;
	const ext = id && languageExtension(id);
	return ext && !name.endsWith(ext) ? name + ext : name;
}

/** Gives the built-in theme picked in the settings, by name: `paper`, `nord`…; empty for the plain look. */
const themeSetting = () =>
	vscode.workspace
		.getConfiguration('arbitraryUi')
		.get<string>('theme', 'slate');

/** Tells whether what the reader changes in the preview's tables goes into the aui file without Save view. */
const savesViewSetting = () =>
	vscode.workspace
		.getConfiguration('arbitraryUi')
		.get<boolean>('saveViewAutomatically', false);

/** Turns on saving table changes at once, for every file, as Always save says: the user's settings, not this workspace's. */
function saveViewFromNowOn() {
	inBackground(
		vscode.workspace
			.getConfiguration('arbitraryUi')
			.update('saveViewAutomatically', true, vscode.ConfigurationTarget.Global)
	);
}

/** Lists the files of `uris` still on disk. */
async function existing(uris: string[]): Promise<vscode.Uri[]> {
	const all = uris.map((u) => vscode.Uri.parse(u));
	const found = await Promise.all(all.map(exists));
	return all.filter((_, i) => found[i]);
}

/**
 * Tells whether a folder's file is data and not a schema: one that describes another file among `names`, or, beside
 * other data, any (an aui.json may name it for them); or an aui file, which says how they compare (see combineFiles).
 */
const isComparedFile = (name: string, names: string[]) =>
	isAuiFile(name)
	|| (isDataFile(name)
		&& !isSchemaOfAnother(name, names)
		&& !(
			isSchemaName(name) && names.some((n) => isDataFile(n) && !isSchemaName(n))
		));

function compare(
	context: vscode.ExtensionContext,
	files: vscode.Uri[],
	title: string,
	restored?: vscode.WebviewPanel,
	inOrder = false
) {
	if (!files.length) {
		restored?.dispose();
		vscode.window.showInformationMessage(
			vscode.l10n.t(
				"Arbitrary UI: none of these files opens in the preview, so there's nothing to compare."
			)
		);
		return;
	}
	// Files kept in order are another comparison than the same ones by name, or the other way round.
	const uris = files.map(String);
	const key = inOrder ? `in order\n${uris.join('\n')}` : uris.sort().join('\n');
	const open = comparisons.get(key);
	if (open) {
		restored?.dispose();
		open.panel.reveal(undefined, true);
	} else
		comparisons.set(
			key,
			new Comparison(context, files, title, key, restored, inOrder)
		);
}

/**
 * Tells whether a diff of two files of this name is better shown as one comparison than as its two
 * sides: images, one over the other, and CSV or TSV files, item by item with the changed cells marked.
 */
const comparesAsOne = (name: string) =>
	fileTypeOf(name)?.mime === 'image/*' || readerKindOf(name) === 'delimited';

/**
 * Turns VS Code's diff of two images or two CSV files (Compare Selected, a changed file in Source
 * Control) into a comparison in the same place: VS Code shows the two sides of a custom editor's
 * diff as two separate previews side by side, never as one.
 */
const diffSides = new (class {
	/** Holds the files whose editor just opened, for a moment: two at once may be a diff's sides. */
	private recent: vscode.Uri[] = [];
	private timer: ReturnType<typeof setTimeout> | undefined;

	opened(context: vscode.ExtensionContext, uri: vscode.Uri) {
		this.recent.push(uri);
		clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			const sides = this.recent;
			this.recent = [];
			if (sides.length === 2) inBackground(this.replace(context, sides));
		}, DIFF_SIDES_MS);
	}

	/**
	 * Closes the diff showing `sides` and compares them in its group. VS Code's API tells a custom
	 * editor's diff tab only by its label (`a.png ↔ b.png`) and by having no input it can describe.
	 */
	private async replace(context: vscode.ExtensionContext, sides: vscode.Uri[]) {
		const names = sides.map(fileName);
		const tab = vscode.window.tabGroups.all
			.flatMap((g) => g.tabs)
			.find(
				(t) => t.input === undefined && names.every((n) => t.label.includes(n))
			);
		if (!tab) return;
		// The label names the old side first (`old.png ↔ new.png`). A changed file's diff in Source
		// Control has one name on both sides: there the old side is the version from git, not on disk.
		const [left] = tab.label.split(' ↔ ');
		const rank = (u: vscode.Uri) =>
			(u.scheme === 'file' ? 2 : 0) + (fileName(u) === left ? 0 : 1);
		const ordered = [...sides].sort((a, b) => rank(a) - rank(b));
		const column = tab.group.viewColumn;
		await vscode.window.tabGroups.close(tab);
		compare(
			context,
			ordered,
			tab.label,
			vscode.window.createWebviewPanel(VIEW_TYPE, tab.label, column, {
				retainContextWhenHidden: true
			}),
			true
		);
	}
})();

/** Sets how close together a diff's two sides open: VS Code opens them in the same moment. */
const DIFF_SIDES_MS = 100;

/** Shows the viewer in a webview panel and keeps it up to date. */
abstract class Panel {
	readonly panel: vscode.WebviewPanel;
	/** Holds what watches the shown files on disk. */
	private watching: vscode.Disposable[] = [];
	private watched: vscode.Uri[] = [];
	private patterns: vscode.RelativePattern[] = [];
	protected readonly disposables: vscode.Disposable[] = [];
	private timer: ReturnType<typeof setTimeout> | undefined;
	/** Remembers when the first change not yet sent came: the send waits no longer than SEND_MAX_WAIT_MS after it. */
	private pendingSince: number | undefined;
	/** Tells whether the webview has loaded and said so. */
	private ready = false;
	/** Holds what was read for the webview before it loaded. */
	private early: Promise<ToWebview | undefined> | undefined;
	/** Says something changed after that read, before the webview loaded. */
	private changedSince = false;
	/** Remembers the problems last warned of, so a re-read that finds the same says nothing. */
	private problems = '';
	/** Remembers the file last said to be unreadable, and why, said once until it reads again. */
	protected unreadable = '';
	/** Numbers the panels opened, for the log to tell their lines apart. */
	private static opened = 0;
	private readonly number = ++Panel.opened;
	/** Marks the panel closed: VS Code throws on reading anything of it after. */
	private closed = false;

	/** Names the panel in the log: its number, and while it is open its tab's title. */
	protected named() {
		return this.closed
			? `panel ${this.number}`
			: `panel ${this.number} “${this.panel.title}”`;
	}

	/** Writes the reader's view edits into the aui file at `uri`, then sends the preview again. */
	protected writeView(uri: vscode.Uri, edits: AuiEdit[]) {
		// Sent at once: a watcher on an aui file that didn't exist yet took seconds to notice it.
		void writeAui(uri, edits).then(
			(saved) => saved && this.sendSoon(),
			// A folder VS Code can't write to: the file can't be made, opened or saved.
			(e: unknown) =>
				vscode.window.showWarningMessage(
					vscode.l10n.t(
						"Arbitrary UI: couldn't write the view into {name}: {reason}",
						{ name: fileName(uri), reason: reasonOf(e) }
					)
				)
		);
	}

	/** Says the shown file can't be read (deleted, renamed, locked): the preview is no longer current. */
	protected sayUnreadable(uri: vscode.Uri, reason: string) {
		this.sayCouldntRead(fileName(uri), reason, uri.toString());
	}

	/** Says why the shown file, read from its bytes in the preview, couldn't be read. */
	private saySkipped(f: SkippedFile) {
		this.sayCouldntRead(f.name, f.error, f.name);
	}

	/** Says `name` couldn't be read and why; not twice running for the same file (`id`) and reason. */
	private sayCouldntRead(name: string, reason: string, id: string) {
		const said = `${id} ${reason}`;
		if (said === this.unreadable) return;
		this.unreadable = said;
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				"Arbitrary UI: couldn't read {name} ({reason}); the preview isn't up to date.",
				{ name, reason: reasonOf(reason) }
			)
		);
	}

	private readonly context: vscode.ExtensionContext;

	/**
	 * Takes `restored`: a panel VS Code brought back from the last session, to show in again, or gave
	 * a custom editor. `title` undefined: VS Code names it (a custom editor's tab is its file).
	 */
	constructor(
		context: vscode.ExtensionContext,
		title: string | undefined,
		restored?: vscode.WebviewPanel
	) {
		this.context = context;
		const assets = vscode.Uri.joinPath(
			context.extensionUri,
			'build',
			'webview'
		);
		const options = { enableScripts: true, localResourceRoots: [assets] };
		this.panel =
			restored
			?? vscode.window.createWebviewPanel(
				VIEW_TYPE,
				title ?? '',
				{ viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
				{ ...options, retainContextWhenHidden: true }
			);
		this.panel.webview.options = options;
		if (title !== undefined) this.panel.title = title;
		this.panel.webview.html = html(this.panel.webview, assets, keptOf(context));
		log(`${this.named()} opened`, 'debug');

		// Its group locks as it opens, or is moved into a split of its own: package.json defaults
		// workbench.editor.autoLockGroups on for it, so files keep opening beside it.
		this.disposables.push(
			// The watcher sees saves too, but not outside the workspace's folders.
			vscode.workspace.onDidSaveTextDocument((d) => {
				if (
					this.watched.some((u) => same(u, d.uri))
					|| this.patterns.some((p) =>
						vscode.languages.match({ pattern: p }, d)
					)
				)
					this.sendSoon();
			}),
			this.panel.webview.onDidReceiveMessage((m: ToHost) => this.receive(m)),
			this.panel.onDidDispose(() => {
				this.closed = true;
				log(`${this.named()} closed`, 'debug');
				this.dispose();
			})
		);
	}

	/** Sends again whenever one of `files`, or a file `patterns` match, changes on disk. */
	protected watch(
		files: vscode.Uri[],
		patterns: vscode.RelativePattern[] = []
	) {
		for (const d of this.watching.splice(0)) d.dispose();
		this.watched = files;
		this.patterns = patterns;
		const byDir = Map.groupBy(files, (u) =>
			vscode.Uri.joinPath(u, '..').toString()
		);
		const all = [
			...[...byDir.values()].map(
				(inDir) =>
					new vscode.RelativePattern(
						vscode.Uri.joinPath(inDir[0], '..'),
						`{${inDir.map(fileName).join(',')}}`
					)
			),
			...patterns
		];
		for (const pattern of all) {
			const watcher = vscode.workspace.createFileSystemWatcher(pattern);
			this.watching.push(
				watcher,
				watcher.onDidChange(() => this.sendSoon()),
				watcher.onDidCreate(() => this.sendSoon()),
				watcher.onDidDelete(() => this.sendSoon())
			);
		}
	}

	/** Shows what's on disk again: a setting it reads changed. */
	refresh() {
		this.sendSoon();
	}

	/** Gives the file an Alt+click points into: the shown one, or for a comparison the `index`th. */
	protected abstract fileAt(index: number | undefined): vscode.Uri | undefined;

	/** Reads from disk what the webview shows now; undefined when there's nothing to show. */
	protected abstract message(): Promise<ToWebview | undefined>;

	protected receive(m: ToHost) {
		if (m.type === 'log') log(`${this.named()}: ${m.message}`, m.level);
		else if (m.type === 'ready') {
			this.ready = true;
			const early = this.early;
			this.early = undefined;
			inBackground(this.send(early));
			if (this.changedSince) this.sendSoon();
			const news = whatsNew(this.context);
			if (news) this.post({ type: 'whatsNew', ...news });
		} else if (m.type === 'showInSource') {
			const uri = this.fileAt(m.file);
			// A file read from its bytes (an image) has no text to select in: the webview reveals there.
			if (uri && !fileTypeOf(fileName(uri))?.document)
				inBackground(select(uri, m.start, m.end));
		} else if (m.type === 'readBeside')
			inBackground(this.readBeside(m.id, m.path));
		else if (m.type === 'listBeside')
			inBackground(this.listBeside(m.id, m.every));
		else if (m.type === 'readRuntime') inBackground(this.readRuntime(m.id));
		else if (m.type === 'saveFile')
			inBackground(this.saveFile(m.id, m.name, m.bytes));
		else if (m.type === 'askWebMedia')
			inBackground(
				askWebMedia(
					m.url,
					// Changes only the dialog's words: a preview can't make it allow more.
					typeof m.onPage === 'number' ? m.onPage : undefined
				).then((load) => this.post({ type: 'webMediaAnswer', id: m.id, load }))
			);
		else if (m.type === 'openLink')
			inBackground(this.openLink(m.id, m.href, m.create));
		else if (m.type === 'unreadable') this.saySkipped(m.file);
		else if (m.type === 'openAui')
			inBackground(
				this.openBeside(m.file, (text) =>
					m.entry === undefined ? undefined : entryOffset(text, m.entry)
				)
			);
		else if (m.type === 'keep') {
			const values = { ...keptOf(this.context), [m.key]: m.value };
			inBackground(this.context.globalState.update(KEPT_STATE, values));
			// The open previews show the display settings picked here too.
			for (const p of openPanels())
				if (p !== this) p.post({ type: 'kept', values });
		} else if (m.type === 'problems') {
			const files = m.files.map((f) => `${f.name}: ${f.error}`).join('; ');
			if (files === this.problems) return;
			this.problems = files;
			if (!files) return;
			const open = vscode.l10n.t('Open');
			inBackground(
				vscode.window
					.showWarningMessage(
						vscode.l10n.t(
							'Arbitrary UI: problems in files beside the data: {files}',
							{
								files
							}
						),
						open
					)
					.then((picked) =>
						picked === open
							? this.openBeside(m.files[0].name, () => m.files[0].at)
							: undefined
					)
			);
		}
	}

	/** Gives the folders the names of the files beside the data start from, nearest first. */
	protected besideFolders(): vscode.Uri[] {
		const at = this.within();
		return at ? [this.folder()!, at.root] : [];
	}

	/**
	 * Opens the file beside the data named `name`, at the offset `offsetIn` finds in its text: where it
	 * stops reading as JSON (FileProblem.at), or an aui file's `files` entry. A name found in none of
	 * besideFolders opens nothing.
	 */
	private async openBeside(
		name: string,
		offsetIn: (text: string) => number | undefined = () => undefined
	) {
		for (const dir of this.besideFolders()) {
			const uri = vscode.Uri.joinPath(dir, name);
			if (!(await exists(uri))) continue;
			const doc = await vscode.workspace.openTextDocument(uri);
			const offset = offsetIn(doc.getText());
			const at = offset === undefined ? undefined : doc.positionAt(offset);
			await vscode.window.showTextDocument(
				doc,
				at && { selection: new vscode.Range(at, at) }
			);
			return;
		}
	}

	/** Gives the shown file's folder, which the data's paths to files start from; none for a comparison. */
	protected folder(): vscode.Uri | undefined {
		return undefined;
	}

	/**
	 * Gives what the data's paths start from: the workspace folder holding the shown file (outside one,
	 * the file's own folder), which a leading `/` names and nothing gets out of, and the file's
	 * folder in it ('' at its root). None for a comparison.
	 */
	private within(): { root: vscode.Uri; fileDir: string } | undefined {
		const dir = this.folder();
		if (!dir) return undefined;
		const root = vscode.workspace.getWorkspaceFolder(dir)?.uri ?? dir;
		return {
			root,
			fileDir:
				dir.path === root.path ? '' : dir.path.slice(root.path.length + 1)
		};
	}

	/** Gives the folder a file saved from the preview starts in; none for a new file, in no folder yet. */
	protected saveFolder(): vscode.Uri | undefined {
		return this.folder();
	}

	/** Saves a file the preview hands over where the reader says, and answers what became of it. */
	private async saveFile(id: number, name: string, bytes: Uint8Array) {
		// Answered even where it fails, or the preview would wait for it for ever.
		const { saved, uri } = await saveFile(name, bytes, this.saveFolder()).catch(
			(e: unknown) => {
				this.post({ type: 'fileSaved', id, saved: 'failed' });
				throw e;
			}
		);
		this.post({ type: 'fileSaved', id, saved });
		if (uri) await offerSaved(uri);
	}

	/** Lists the shown files the data may name by their names alone (a compared image's own document); none by default. */
	protected namedFiles(): { name: string; uri: vscode.Uri }[] {
		return [];
	}

	/**
	 * Lists the files at and below the shown file's folder the viewer reads, or `every` one
	 * (core's filesBelow): none outside a folder.
	 */
	private async listBeside(id: number, every = false) {
		const at = this.within();
		const files = at
			? await filesBelow(
					at.fileDir,
					namesIn(at.root),
					every ? { every, max: MAX_EXPORTED } : {}
				).catch(() => [])
			: [];
		this.post({ type: 'filesBeside', id, files });
	}

	/** Reads the code an exported page holds, which the build puts in `build/export` (scripts/copy-renderer.ts). */
	private async readRuntime(id: number) {
		const read = (file: string) =>
			readBytes(
				vscode.Uri.joinPath(this.context.extensionUri, 'build', 'export', file)
			);
		const code = await Promise.all([
			read('runtime.js'),
			read('runtime.css')
		]).then(
			([js, css]) => ({ js, css }),
			(e: unknown) => ({ problem: messageOf(e) })
		);
		this.post({ type: 'runtime', id, code });
	}

	/** Reads a file by the data's path to it (folderPath): a shown file it names, else one within `within()`. */
	private async readBeside(id: number, path: string) {
		const name = path.replace(/^\.\//, '');
		const own = this.namedFiles().find((f) => f.name === name)?.uri;
		const at = this.within();
		const bytes = own
			? await readBytes(own).then(
					(b) => b,
					() => undefined
				)
			: at
				&& (await readInFolder(
					at.fileDir,
					path,
					(p) =>
						readBytes(vscode.Uri.joinPath(at.root, ...p.split('/'))).then(
							(b) => b,
							() => undefined
						),
					namesIn(at.root)
				));
		this.post({
			type: 'beside',
			id,
			bytes
		});
	}

	/**
	 * Opens a link in the shown file to a path (core's followLink), within `within()`: a file opens in a tab of
	 * its own at the heading the link names, a folder shows in the Explorer. A missing file is made,
	 * empty, only when the reader asked (`create`). Answered by `id`, with what became of it.
	 */
	private async openLink(id: number, href: string, create?: boolean) {
		this.post({
			type: 'linkOpened',
			id,
			result: await this.followed(href, create).catch(
				(e: unknown): LinkAnswer => {
					console.error(e);
					return { failed: true, reason: messageOf(e) };
				}
			)
		});
	}

	private async followed(href: string, create?: boolean): Promise<LinkAnswer> {
		const at = this.within();
		if (!at) return { noFolder: true };
		const uriOf = (path: string) =>
			path ? vscode.Uri.joinPath(at.root, ...path.split('/')) : at.root;
		const open = async (path: string, fragment?: string) => {
			// The file with the link stays open: a tab VS Code opened as a preview would give way to it.
			if (this.panel.active)
				await vscode.commands.executeCommand('workbench.action.keepEditor');
			await openLinked(uriOf(path), fragment, this.panel.viewColumn);
			return { opened: true as const };
		};
		const result = await followLink(
			at.fileDir,
			href,
			{
				find: (path) => inFolder(path, namesIn(at.root)),
				kindAt: (path) =>
					Promise.resolve(vscode.workspace.fs.stat(uriOf(path))).then(
						({ type }) =>
							type & vscode.FileType.Directory ? 'folder' : 'file',
						() => undefined
					)
			},
			{
				open,
				// In VS Code's own editor.
				openOther: open,
				async showFolder(path) {
					await vscode.commands.executeCommand('revealInExplorer', uriOf(path));
					return true;
				},
				makeMissing: (path, fragment) => async () => {
					const uri = uriOf(path);
					await vscode.workspace.fs.createDirectory(
						vscode.Uri.joinPath(uri, '..')
					);
					await vscode.workspace.fs.writeFile(uri, new Uint8Array());
					await open(path, fragment);
					return { made: true };
				}
			}
		);
		if (!('missing' in result)) return result;
		if (!create || !result.create)
			return { missing: true, canCreate: !!result.create };
		await result.create();
		return { opened: true };
	}

	/** Tells whether the webview has shown what it was last sent. */
	private shownOnce = false;
	/** Holds a heading to bring into view once the file shows. */
	private heading: string | undefined;

	/** Brings the heading a link named into view, once the file shows. */
	showHeading(fragment: string) {
		if (this.shownOnce) this.post({ type: 'heading', fragment });
		else this.heading = fragment;
	}

	protected sendSoon() {
		// Until the webview has loaded, read now and send once it asks: VS Code would hold a message
		// sent sooner, and a 200 MB file would then be sent and shown twice.
		// A change is read once it has: as it comes, VS Code may not say yet that the text is unsaved, and
		// the file on disk would be read.
		if (!this.ready) {
			if (this.early) this.changedSince = true;
			else this.early = this.message();
			return;
		}
		clearTimeout(this.timer);
		const now = Date.now();
		this.pendingSince ??= now;
		const wait = Math.min(
			SEND_DELAY_MS,
			Math.max(0, this.pendingSince + SEND_MAX_WAIT_MS - now)
		);
		this.timer = setTimeout(() => {
			this.pendingSince = undefined;
			inBackground(this.send());
		}, wait);
	}

	private async send(prepared?: Promise<ToWebview | undefined>) {
		const message = await (prepared ?? this.message());
		if (!message) return;
		this.post(message);
		this.shownOnce = true;
		if (this.heading) this.post({ type: 'heading', fragment: this.heading });
		this.heading = undefined;
	}

	/** Sends every message to the webview, all through here: VS Code types postMessage's as any. */
	protected post(m: ToWebview) {
		// Refused once the panel is closed, when nobody is left to show it to: at once, or later.
		try {
			this.panel.webview.postMessage(m).then(undefined, () => {});
		} catch {
			// Disposed.
		}
	}

	dispose() {
		clearTimeout(this.timer);
		for (const d of [...this.watching.splice(0), ...this.disposables.splice(0)])
			d.dispose();
		this.panel.dispose();
	}
}

type WriteText = Extract<ToHost, { type: 'writeText' }>;

/** Shows the preview: the active data file, with its options and CSS. */
class Following extends Panel {
	/** The file it shows; `follow` changes it. */
	uri!: vscode.Uri;
	private sidecars!: {
		aui: vscode.Uri;
		css: vscode.Uri;
		/** Points to `name.schema.json`, the schema when the data's `"$schema"` names none beside it. */
		schema: vscode.Uri;
		/** Holds where the data's own `"$schema"` points, when that's a file beside it. */
		namedSchema?: vscode.Uri;
		/** Holds where the files the schema's `$ref`s name are, or would be. */
		schemaRefs?: vscode.Uri[];
		/** Holds where the `aui.json` of its folder, in its workspace folder, can be. */
		folderAui: FolderAuiAt;
		/** Holds the file of its name that its type joins to its document: `song.lrc` beside `song.mp3`. */
		companion?: vscode.Uri;
	};

	private readonly pinned: boolean;
	/** Holds the schemas the shown file goes by that are on the web. */
	private readonly webSchemas: WebSchemas;
	/** Marks the tab as the file's text editor (TEXT_EDITOR_TYPE): a value changed in it is left unsaved. */
	private readonly holdsText: boolean;

	/**
	 * Takes `pinned`: the file's own editor (a sound file opened with Arbitrary UI): it shows only that
	 * file, in a tab VS Code names, and isn't the preview that follows the active editor.
	 */
	constructor(
		context: vscode.ExtensionContext,
		uri: vscode.Uri,
		restored?: vscode.WebviewPanel,
		pinned = false,
		holdsText = false
	) {
		super(context, pinned ? undefined : vscode.l10n.t('Preview'), restored);
		this.webSchemas = new WebSchemas(
			schemaRules,
			keptSchemas(context),
			() => this.sendSoon(),
			schemaFetch(context)
		);
		this.pinned = pinned;
		this.holdsText = holdsText;
		this.follow(uri);
		this.disposables.push(
			{ dispose: () => inBackground(this.sayTypedLost()) },
			vscode.window.onDidChangeTextEditorSelection((e) => this.cursorMoved(e)),
			// The preview shows what the editor holds, saved or not: it follows what's typed.
			vscode.workspace.onDidChangeTextDocument((e) => {
				if (!e.contentChanges.length || !same(e.document.uri, this.uri)) return;
				if (this.typing) this.unsent = true;
				else this.sendSoon();
			}),
			// Closed without saving: the file on disk is the text again.
			vscode.workspace.onDidCloseTextDocument((d) => {
				if (same(d.uri, this.uri)) this.sendSoon();
			}),
			// Change Language Mode closes the document and opens it again in the new language.
			vscode.workspace.onDidOpenTextDocument((d) => {
				if (isUntitled(d.uri) && same(d.uri, this.uri)) this.sendSoon();
			})
		);
	}

	private cursorTimer: ReturnType<typeof setTimeout> | undefined;

	/**
	 * Brings the value at the editor's cursor in the shown file into view: the preview shows the
	 * editor's text, saved or not. Not for a selection made by a command, such as Alt+click in the
	 * preview selecting the value.
	 */
	private cursorMoved(e: vscode.TextEditorSelectionChangeEvent) {
		const doc = e.textEditor.document;
		if (
			!same(doc.uri, this.uri)
			|| e.kind === vscode.TextEditorSelectionChangeKind.Command
			|| !vscode.workspace
				.getConfiguration('arbitraryUi')
				.get<boolean>('followCursor', true)
		)
			return;
		const offset = doc.offsetAt(e.selections[0].active);
		clearTimeout(this.cursorTimer);
		this.cursorTimer = setTimeout(
			() => this.post({ type: 'cursor', offset }),
			CURSOR_DELAY_MS
		);
	}

	/** Tells whether it shows `uri`. */
	shows(uri: vscode.Uri) {
		return same(this.uri, uri);
	}

	/** Shows another data file, with its own sidecars. */
	follow(uri: vscode.Uri) {
		if (this.uri && same(this.uri, uri)) return;
		this.uri = uri;
		this.webSchemas.reset();
		const dir = vscode.Uri.joinPath(onDisk(uri), '..');
		const name = fileName(uri);
		const names = sidecarNames(name);
		this.sidecars = {
			aui: vscode.Uri.joinPath(dir, names.aui),
			css: vscode.Uri.joinPath(dir, names.css),
			schema: vscode.Uri.joinPath(dir, names.schema),
			folderAui: folderAuiOf([onDisk(uri)])
		};
		const companion = companionName(name);
		if (companion)
			this.sidecars.companion = vscode.Uri.joinPath(dir, companion);
		if (!this.pinned)
			this.panel.title = vscode.l10n.t('Preview {name}', {
				name: dataStem(name)
			});
		this.watchSidecars();
		this.sendSoon();
	}

	/** Watches the data, its sidecars and its folders' aui files. */
	private watchSidecars() {
		const {
			aui,
			css,
			schema,
			namedSchema,
			schemaRefs = [],
			folderAui,
			companion
		} = this.sidecars;
		this.watch([
			this.uri,
			aui,
			css,
			schema,
			...(namedSchema ? [namedSchema] : []),
			...schemaRefs,
			...folderAui.uris,
			...(companion ? [companion] : [])
		]);
	}

	/** Watches the schema file the data itself names, beside `name.schema.json`, as it changes. */
	private watchNamedSchema(text: string) {
		const local = namedSchema(text, fileName(this.uri))?.path;
		const at = local
			? vscode.Uri.joinPath(onDisk(this.uri), '..', local)
			: undefined;
		const was = this.sidecars.namedSchema;
		if (at === was || (at && was && same(at, was))) return;
		this.sidecars.namedSchema = at;
		this.watchSidecars();
	}

	/** Watches the files the schema's `$ref`s name, there or not yet, by path from the data's folder. */
	private watchSchemaRefs(paths: string[]) {
		const dir = vscode.Uri.joinPath(onDisk(this.uri), '..');
		const {
			schemaRefs: was = [],
			aui,
			css,
			schema,
			namedSchema
		} = this.sidecars;
		const refs = paths
			.map((p) => vscode.Uri.joinPath(dir, p))
			.filter(
				(u) =>
					![aui, css, schema, namedSchema].some((own) => own && same(own, u))
			);
		if (refs.length === was.length && refs.every((u, i) => same(u, was[i])))
			return;
		this.sidecars.schemaRefs = refs;
		this.watchSidecars();
	}

	protected fileAt() {
		return this.uri;
	}

	protected override receive(m: ToHost) {
		if (m.type === 'writeText') {
			const { id } = m;
			this.writes = this.writes.then(async () => {
				const problem = await this.write(m).catch((e: unknown) => messageOf(e));
				// What was typed is in the file, though the preview may close before it can say so.
				if (problem === undefined) this.typed = undefined;
				this.askedOnClose = !!this.document()?.isDirty;
				this.post({ type: 'textWritten', id, problem });
			});
			inBackground(this.writes);
			return;
		}
		if (m.type === 'settled') {
			this.writes = this.writes.then(() => {
				this.live = undefined;
				if (this.unsent) this.sendSoon();
			});
			inBackground(this.writes);
			return;
		}
		if (m.type === 'typed') {
			this.typed = m.text;
			this.refused = false;
			this.askedOnClose = !!this.document()?.isDirty;
			return;
		}
		if (m.type === 'typedWritten') {
			this.refused = !m.done;
			this.typedAsked.get(m.id)?.();
			this.typedAsked.delete(m.id);
			return;
		}
		if (m.type === 'loadSchema') {
			inBackground(this.webSchemas.load(m.url, askWebSchema));
			return;
		}
		if (m.type === 'renamed') {
			inBackground(renameInAui(this.sidecars.aui, m.renamed));
			return;
		}
		if (m.type !== 'saveView') return super.receive(m);
		if (isUntitled(this.uri))
			inBackground(this.saveFirst(this.uri, m.edits, m.always));
		else {
			if (m.always) saveViewFromNowOn();
			if (m.edits.length) this.writeView(this.sidecars.aui, m.edits);
			// An option a folder file's `files` entry set goes back into it, by its path from the workspace folder.
			const root = this.sidecars.folderAui.root;
			for (const f of m.folders ?? [])
				if (root) this.writeView(vscode.Uri.joinPath(root, f.path), f.edits);
		}
	}

	/** Holds what is typed in a field of the preview and isn't in the file's text yet. */
	private typed: string | undefined;
	/** Says the file couldn't take it as it was last saved. */
	private refused = false;
	/** Holds who waits for what is typed to be written, by the question's number. */
	private readonly typedAsked = new Map<number, () => void>();
	private asked = 0;
	/** Says the tab showed unsaved when last looked at: VS Code asks before it closes one. */
	private askedOnClose = false;
	/** Ends once the last write has: each goes by what the one before left. */
	private writes: Promise<void> = Promise.resolve();
	/** Holds what is typed so far in an open field, as the text document has it. */
	private live:
		| {
				/** Holds the text without it. */
				base: string;
				/** Holds the document's version with it: changed since, it is a change like any other. */
				version: number;
				/** Counts the document's undo steps it takes. */
				steps: number;
				/** Says the preview shows the text without it. */
				baseShown: boolean;
		  }
		| undefined;
	/** Says the document is being changed by what is typed in an open field. */
	private typing = false;
	/** Says the document changed so since the preview was last given its text. */
	private unsent = false;

	/** Finds the shown file's text document, where VS Code holds one. */
	private document() {
		return vscode.workspace.textDocuments.find((d) => same(d.uri, this.uri));
	}

	/**
	 * Writes a change the preview asks for. What is typed in a field still open goes into the document as it is
	 * typed, in the file's own tab: the tab is then unsaved, and saving, closing and undoing it are VS Code's, as
	 * in a text editor.
	 */
	private async write(m: WriteText): Promise<string | undefined> {
		if (!m.live && !m.over) return writeRange(this.uri, m, !this.holdsText);
		this.typing = true;
		const problem = await this.writeTyped(m).finally(
			() => (this.typing = false)
		);
		// The field is done, and the preview has yet to show what it wrote.
		if (problem === undefined && !m.live && m.text !== m.was && this.unsent)
			this.sendSoon();
		return problem;
	}

	/** Writes what is typed so far, in place of what was before (`over`), for one undo to take back all of it. */
	private async writeTyped(m: WriteText): Promise<string | undefined> {
		const { live } = this;
		const doc = this.document();
		const back = m.over && m.text === m.was;
		if (!doc || !m.over) {
			const base = doc?.getText() ?? '';
			const baseShown = !this.unsent;
			const problem = await writeRange(this.uri, m, false);
			if (problem === undefined && doc)
				this.live = { base, version: doc.version, steps: 1, baseShown };
			return problem;
		}
		if (live?.version !== doc.version || textMark(live.base) !== m.mark)
			return changedMeanwhile(fileName(this.uri));
		let { steps } = live;
		if (m.focused && (await this.undone(doc, live))) {
			const problem = back ? undefined : await writeRange(this.uri, m, false);
			if (problem !== undefined) {
				await repeated('redo', steps);
				live.version = doc.version;
				return problem;
			}
			steps = 1;
		} else {
			// Undo is for what has the keyboard, and this doesn't: the document gets what differs.
			const to = back ? { text: live.base } : changedText(doc, live.base, m);
			if (to.problem !== undefined) return to.problem;
			if (!(await writeDifference(doc, to.text)))
				return vscode.l10n.t("Couldn't write {name}.", {
					name: fileName(this.uri)
				});
			steps++;
		}
		if (back && live.baseShown) this.unsent = false;
		this.live =
			m.live && !back ? { ...live, version: doc.version, steps } : undefined;
		return undefined;
	}

	/** Takes what is typed so far back by VS Code's undo; says whether that left the text without it. */
	private async undone(
		doc: vscode.TextDocument,
		live: { base: string; version: number; steps: number }
	): Promise<boolean> {
		if (!this.panel.active) return false;
		await repeated('undo', live.steps);
		if (doc.getText() === live.base) return true;
		// It took back something else, or nothing.
		if (doc.version !== live.version) await repeated('redo', live.steps);
		return false;
	}

	/**
	 * Has the file's own tab write what is typed in a field into `doc`, about to be saved. Not the preview beside a text
	 * editor: it saves as part of writing a field, which would wait here for itself, and VS Code stops asking a
	 * listener that ran out of time a few times.
	 */
	beforeSave(
		doc: vscode.TextDocument,
		reason: vscode.TextDocumentSaveReason
	): Promise<void> | undefined {
		if (!this.holdsText || !same(doc.uri, this.uri)) return undefined;
		// Saved by itself, after a delay: the document has what was typed so far, and the reader types on.
		if (reason === vscode.TextDocumentSaveReason.AfterDelay) return this.writes;
		if (this.typed === undefined && !this.live) return this.writes;
		const id = ++this.asked;
		const done = new Promise<void>((resolve) =>
			this.typedAsked.set(id, resolve)
		);
		this.post({ type: 'writeTyped', id });
		return done.then(() => this.writes);
	}

	/**
	 * Offers what was typed to copy, where the preview closed over it. Not where VS Code asked, as it closed a tab
	 * that showed unsaved: the reader let it go. The file still unsaved, it is open elsewhere, and nothing asked.
	 */
	private async sayTypedLost() {
		// The click that closed the preview may have had the field write first.
		await this.writes.catch(() => {});
		const { typed } = this;
		if (typed === undefined) return;
		if (
			this.holdsText
			&& this.askedOnClose
			&& !this.refused
			&& !this.document()?.isDirty
		)
			return;
		const copy = vscode.l10n.t('Copy what I typed');
		inBackground(
			vscode.window
				.showWarningMessage(
					vscode.l10n.t(
						"Arbitrary UI: the preview of {name} closed before what you typed was written, so it isn't in the file.",
						{ name: fileName(this.uri) }
					),
					copy
				)
				.then((picked) =>
					picked === copy ? vscode.env.clipboard.writeText(typed) : undefined
				)
		);
	}

	/**
	 * Saves the untitled file `untitled` through Save As, its aui file going beside it, then writes
	 * the view there. Cancelled, nothing changes.
	 */
	private async saveFirst(
		untitled: vscode.Uri,
		edits: AuiEdit[],
		always: boolean | undefined
	) {
		const saved = await vscode.workspace.save(untitled);
		if (!saved || isUntitled(saved)) return;
		if (always) saveViewFromNowOn();
		if (same(this.uri, untitled)) this.follow(saved);
		this.writeView(
			vscode.Uri.joinPath(saved, '..', sidecarNames(fileName(saved)).aui),
			edits
		);
	}

	protected async message(): Promise<ToWebview | undefined> {
		const uri = this.uri;
		const version = this.document()?.version;
		const read = await readShown(uri);
		// Another file was followed meanwhile: its send is due.
		if (!same(uri, this.uri)) return undefined;
		if ('error' in read) {
			this.sayUnreadable(uri, read.error);
			return undefined;
		}
		this.unreadable = '';
		const { text } = read;
		this.watchNamedSchema(head(text));
		const { companion: companionUri } = this.sidecars;
		const folder = folderOf(onDisk(uri));
		const looked: string[] = [];
		this.webSchemas.start();
		const [beside, folderAui, companion, modified] = await Promise.all([
			readBeside(
				{
					read: (path) => {
						looked.push(path);
						return folder.read(path);
					}
				},
				fileName(uri),
				head(text),
				{
					web: (url) => this.webSchemas.read(url),
					folderAui: !!this.sidecars.folderAui.root
				}
			),
			readFolderAuiAt(this.sidecars.folderAui),
			companionUri && readText(companionUri),
			isUntitled(uri) ? 0 : modifiedOf(uri)
		]);
		if (!same(uri, this.uri)) return undefined;
		this.watchSchemaRefs(looked);
		if (this.holdsText) {
			await this.writes;
			// Typed in meanwhile: the preview is past this text.
			if (version !== undefined && this.document()?.version !== version) {
				this.sendSoon();
				return undefined;
			}
			this.unsent = false;
			if (this.live) this.live.baseShown = false;
		}
		return {
			type: 'doc',
			text,
			name: readName(uri),
			modified,
			auiText: beside.auiText,
			css: beside.css,
			schema: beside.schema,
			schemaPath: beside.schemaPath,
			schemaFiles: beside.schemaFiles,
			schemaLoads: this.webSchemas.loads,
			folderAui,
			companion,
			theme: themeSetting(),
			language: vscode.env.language,
			// An untitled file has nowhere for options yet: it keeps the bar, whose Save view saves the
			// file first.
			savesView: savesViewSetting() && !isUntitled(uri),
			webMediaSites: webMediaSites(),
			...(onDisk(uri) !== uri && { readOnly: true as const }),
			...(this.holdsText && { asTyped: true as const }),
			// Past the limit there is no text document, whose save VS Code refuses over a newer file.
			...(text.length > SYNC_LIMIT && { savesOver: true as const }),
			state: { kind: 'follow', uri: uri.toString() }
		};
	}

	protected override folder() {
		return vscode.Uri.joinPath(onDisk(this.uri), '..');
	}

	protected override saveFolder() {
		return isUntitled(this.uri) ? undefined : this.folder();
	}

	override dispose() {
		clearTimeout(this.cursorTimer);
		if (preview === this) preview = undefined;
		editors.delete(this);
		super.dispose();
	}
}

/** Shows several files as one document, the way the web app opens files dropped together. */
class Comparison extends Panel {
	/** Remembers the names of the files last left out, so a save doesn't repeat the warning. */
	private skipped = '';
	private readonly files: vscode.Uri[];
	private readonly title: string;
	private readonly key: string;
	/** Keeps the files in the order given instead of by name: a diff's old side, then its new one. */
	private readonly inOrder: boolean;
	/** Names each file as the comparison does, `files` in order: those of one name told apart (namesOf). */
	private readonly names: string[];

	constructor(
		context: vscode.ExtensionContext,
		files: vscode.Uri[],
		title: string,
		key: string,
		restored?: vscode.WebviewPanel,
		inOrder = false
	) {
		super(context, vscode.l10n.t('Compare {title}', { title }), restored);
		this.files = files;
		this.title = title;
		this.key = key;
		this.inOrder = inOrder;
		this.names = namesOf(files);
		// A side shown from Git (a changed file's old version) has its files beside it on disk.
		this.places = files.map(onDisk);
		this.ownAui = ownAuiOf(this.places).filter(
			(u, i, all) => all.findIndex((v) => same(u, v)) === i
		);
		const around = folderAuiOf(this.places);
		// Nothing but aui files: they are the data compared, so no folder's is options.
		this.folderAui = files.every((u) => isAuiFile(fileName(u)))
			? { ...around, paths: [], uris: [] }
			: around;
		this.state = context.workspaceState;
		const rulesName = comparisonAuiName(files.map(fileName));
		this.rulesAmong = files.find((u) => fileName(u) === rulesName);
		this.rules = this.rulesAmong ?? rememberedRules(this.state, key);
		this.watchAll();
	}

	private readonly state: vscode.Memento;
	/** Holds where each compared file is on disk (onDisk): what lies beside it is found from there. */
	private readonly places: vscode.Uri[];
	/** Holds the rules file opened among the compared files, which the comparison always reads. */
	private readonly rulesAmong: vscode.Uri | undefined;
	/** Holds the aui file that keeps the comparison's rules: the one among the files, else the one picked. */
	private rules: vscode.Uri | undefined;

	private watchAll() {
		this.watch([
			...this.files,
			...this.ownAui,
			...this.folderAui.uris,
			...(this.rules && !this.rulesAmong ? [this.rules] : [])
		]);
	}

	/** Holds where the compared data files' own aui files can be, those not picked among them. */
	private readonly ownAui: vscode.Uri[];
	/** Holds where the `aui.json` in the compared files' folders can be, in their workspace folder. */
	private readonly folderAui: FolderAuiAt;

	/** Holds the compared files that could be read, in the order sent: an Alt+click's index is into these. */
	private sent: vscode.Uri[] = [];

	/** Gives the first compared file's folder. */
	protected override saveFolder() {
		return vscode.Uri.joinPath(this.places[0], '..');
	}

	protected override namedFiles() {
		return this.files.map((uri, i) => ({ name: this.names[i], uri }));
	}

	/** Names the compared files' folders, the rules file's, then the workspace folder's. */
	protected override besideFolders() {
		const dirs = [...this.places, ...(this.rules ? [this.rules] : [])].map(
			(u) => vscode.Uri.joinPath(u, '..')
		);
		if (this.folderAui.root) dirs.push(this.folderAui.root);
		return dirs.filter((d, i) => dirs.findIndex((e) => same(e, d)) === i);
	}

	/** Gives a file's path in the workspace folder, whose aui.json files are named so; outside one, its whole path. */
	private pathOf(uri: vscode.Uri) {
		return pathIn(this.folderAui.root, uri) ?? uri.path;
	}

	/** Names a compared file's own aui file as the file is named, by which it is found; `name` where two versions share it. */
	private auiNameOf(uri: vscode.Uri, name: string) {
		const of = this.places.flatMap((p, i) => {
			const own = vscode.Uri.joinPath(p, '..', sidecarNames(fileName(p)).aui);
			return same(own, uri) ? [i] : [];
		});
		return of.length === 1 ? sidecarNames(this.names[of[0]]).aui : name;
	}

	protected fileAt(index: number | undefined) {
		return index === undefined ? undefined : this.sent[index];
	}

	protected override receive(m: ToHost) {
		if (m.type === 'saveView') return void this.saveView(m.edits, m.always);
		if (m.type !== 'skipped') return super.receive(m);
		const names = m.files.map((f) => f.name).join(', ');
		if (names === this.skipped) return;
		this.skipped = names;
		vscode.window.showWarningMessage(
			vscode.l10n.t('Arbitrary UI: left out of the comparison: {files}', {
				files: m.files.map((f) => `${f.name} (${f.error})`).join('; ')
			})
		);
	}

	/** Writes the view into the rules file, asking which one first when there is none yet. */
	private async saveView(edits: AuiEdit[], always?: boolean) {
		if (always) saveViewFromNowOn();
		if (!this.rules) {
			const picked = await pickRulesFile(this.places);
			if (!picked) return;
			this.rules = picked;
			await rememberRules(this.state, this.key, picked);
			this.watchAll();
		}
		const rules = ruleEdits(edits);
		if (rules.length) this.writeView(this.rules, rules);
	}

	protected async message(): Promise<ToWebview> {
		const picked = this.rules && !this.rulesAmong ? [this.rules] : [];
		const [reads, ownAui, folderAui, rules] = await Promise.all([
			Promise.all(this.files.map((u, i) => readDataOrWhy(u, this.names[i]))),
			readNamed(this.ownAui),
			readFolderAuiAt(this.folderAui),
			readNamed(picked)
		]);
		// A file gone from disk, or locked, is left out and said, not compared as empty. Each carries its
		// path in the workspace folder: an aui.json the folders' layers read is left out of the files
		// combined (core's openTogether).
		const read = this.files.flatMap((uri, i) => {
			const r = reads[i];
			const path = this.pathOf(uri);
			return 'text' in r
				? [
						{
							uri,
							file: {
								name: this.names[i],
								...(typeof r.text === 'string' ? { text: r.text } : r.text),
								path
							}
						}
					]
				: [];
		});
		const unreadable = this.files.flatMap((_, i) => {
			const r = reads[i];
			return 'error' in r ? [`${this.names[i]} (${r.error})`] : [];
		});
		if (unreadable.join() !== this.unreadable) {
			this.unreadable = unreadable.join();
			if (unreadable.length)
				vscode.window.showWarningMessage(
					vscode.l10n.t('Arbitrary UI: left out of the comparison: {files}', {
						files: unreadable.join('; ')
					})
				);
		}
		this.sent = read.map((r) => r.uri);
		return {
			type: 'files',
			files: [
				...read.map((r) => r.file),
				...rules.map(({ name, text }) => ({ name, text })),
				...ownAui.map(({ uri, name, text }) => ({
					name: this.auiNameOf(uri, name),
					text,
					path: this.pathOf(uri)
				}))
			],
			...(this.inOrder && { inOrder: true }),
			folderAui,
			savesView: savesViewSetting() && !!this.rules,
			...(this.rules && { auiName: fileName(this.rules) }),
			theme: themeSetting(),
			language: vscode.env.language,
			webMediaSites: webMediaSites(),
			state: {
				kind: 'compare',
				uris: this.files.map(String),
				title: this.title,
				...(this.inOrder && { inOrder: true })
			}
		};
	}

	override dispose() {
		comparisons.delete(this.key);
		super.dispose();
	}
}

async function select(uri: vscode.Uri, start: number, end: number) {
	const doc = await vscode.workspace.openTextDocument(uri);
	const range = new vscode.Range(doc.positionAt(start), doc.positionAt(end));
	const visible = vscode.window.visibleTextEditors.find(
		(e) => e.document === doc
	);
	const editor = await vscode.window.showTextDocument(doc, {
		viewColumn: visible?.viewColumn,
		selection: range
	});
	editor.revealRange(
		range,
		vscode.TextEditorRevealType.InCenterIfOutsideViewport
	);
}

/**
 * Follows a column or a markdown block renamed in a data file through its own aui file (core's
 * renamedInAui): the keys and options that name it, and the formulas that read a column. Nothing
 * where there is no aui file, or it names it nowhere. An aui file with unsaved changes is left as it
 * is, and said.
 */
async function renameInAui(aui: vscode.Uri, r: Renamed) {
	if (!(await exists(aui))) return;
	const doc = await openAsRead(aui);
	const before = doc.getText();
	const after = renamedInAui(before, r);
	if (after === before) return;
	const name = fileName(aui);
	if (doc.isDirty) {
		const { from, to } = r;
		vscode.window.showWarningMessage(
			r.kind === 'column'
				? vscode.l10n.t(
						'Arbitrary UI: {name} has unsaved changes, so it still names the column “{from}”. Save it, then rename “{from}” to “{to}” in it.',
						{ name, from, to }
					)
				: vscode.l10n.t(
						'Arbitrary UI: {name} has unsaved changes, so it still names the block “{from}”. Save it, then rename “{from}” to “{to}” in it.',
						{ name, from, to }
					)
		);
		return;
	}
	if (!(await replaceText(doc, after)) || !(await doc.save()))
		vscode.window.showWarningMessage(
			vscode.l10n.t("Arbitrary UI: couldn't write the view into {name}.", {
				name
			})
		);
}

/**
 * Gives the file on disk that a document shown from Git stands for (the old side of a diff). Git's
 * address keeps the file's path in its query, so a path worked out beside it reads the same file
 * again: its aui file and schema would be the data's own text. Any other address is its own.
 */
function onDisk(uri: vscode.Uri): vscode.Uri {
	if (uri.scheme !== 'git') return uri;
	try {
		const { path } = JSON.parse(uri.query) as { path?: unknown };
		return typeof path === 'string' ? vscode.Uri.file(path) : uri;
	} catch {
		return uri;
	}
}

/**
 * Replaces the characters from `start` to `end` of a file's text: a value the reader changed in the
 * preview. With `save`, a file without unsaved changes is saved at once: the preview beside a text
 * editor may be all that is in view, with no tab to show the change unsaved. One with unsaved
 * changes takes the change among them and stays unsaved: saving would save the reader's other
 * changes unasked (an untitled file, Save As). Without `save` (the file's own tab, which shows it
 * unsaved), nothing is saved. Nothing is written where the text isn't the one the preview read: the
 * same value could stand in another row at that place. A file past SYNC_LIMIT has no text document: it is written as
 * its bytes, at once (writeBytesRange). Resolves to why nothing was written, or undefined once done.
 */
async function writeRange(
	uri: vscode.Uri,
	c: WriteText,
	save: boolean
): Promise<string | undefined> {
	const name = fileName(uri);
	// An untitled file has no size on disk, and is never past the limit.
	if (
		!isUntitled(uri)
		&& (await vscode.workspace.fs.stat(uri)).size > SYNC_LIMIT
	) {
		// Written with what is beside it, so a row added above can't put another in its place.
		const [before, after] = c.beside;
		return writeBytesRange(uri, {
			start: c.start - before.length,
			end: c.end + after.length,
			text: before + c.text + after,
			was: before + c.was + after
		});
	}
	const doc = await vscode.workspace.openTextDocument(uri);
	const unsaved = doc.isDirty;
	const range = new vscode.Range(
		c.from.line,
		c.from.character,
		c.to.line,
		c.to.character
	);
	if (
		plainLineEnds(doc.getText(range)) !== plainLineEnds(c.was)
		|| textMark(doc.getText()) !== c.mark
	)
		return changedMeanwhile(name);
	const fit = fitted(doc, doc.getText(), c, {
		start: doc.offsetAt(range.start),
		end: doc.offsetAt(range.end)
	});
	if (fit.problem !== undefined) return fit.problem;
	const edit = new vscode.WorkspaceEdit();
	edit.replace(uri, range, fit.text);
	if (
		!(await vscode.workspace.applyEdit(edit))
		|| (save && !unsaved && !(await doc.save()))
	)
		return vscode.l10n.t("Couldn't write {name}.", { name });
	return undefined;
}

type Fit = { text: string; problem?: undefined } | { problem: string };

/**
 * Gives a change's text as it goes over `at` of `was`, the text of `doc`: VS Code saves the file in its encoding, and a
 * character that lacks would go as a question mark.
 */
function fitted(
	doc: vscode.TextDocument,
	was: string,
	{ text }: WriteText,
	{ start, end }: { start: number; end: number }
): Fit {
	const holds = holdsIn(doc.encoding);
	if (!holds) return { text };
	const name = fileName(doc.uri);
	const whole = was.slice(0, start) + text + was.slice(end);
	const fit = escapeUnfit(whole, holds, escapesOf(saveFormat(name, whole)), {
		from: start,
		to: start + text.length
	});
	if (fit.text === undefined)
		return { problem: unfitText(name, doc.encoding, fit.missing) };
	return {
		text: fit.text.slice(
			start,
			fit.text.length - (whole.length - start - text.length)
		)
	};
}

/** Gives `base`, a text `doc` had, with a change made in it. */
function changedText(
	doc: vscode.TextDocument,
	base: string,
	c: WriteText
): Fit {
	const start = placeOffset(base, c.from);
	const end = placeOffset(base, c.to);
	const fit = fitted(doc, base, c, { start, end });
	if (fit.problem !== undefined) return fit;
	const eol = doc.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
	const text = plainLineEnds(fit.text).replaceAll('\n', eol);
	return { text: base.slice(0, start) + text + base.slice(end) };
}

/** Finds the offset of a place given by line in `text`, whose lines end as VS Code holds them. */
function placeOffset(text: string, { line, character }: LinePlace): number {
	let start = 0;
	for (let i = 0; i < line; i++) start = text.indexOf('\n', start) + 1;
	return start + character;
}

/** Runs VS Code's undo or redo in the active editor, `times` over. */
async function repeated(command: 'undo' | 'redo', times: number) {
	for (let i = 0; i < times; i++) await vscode.commands.executeCommand(command);
}

/** Says a change isn't made, as the text isn't the one it was made on. */
const changedMeanwhile = (name: string) =>
	vscode.l10n.t(
		'{name} changed since the preview read it. Change the value again.',
		{ name }
	);

/** Says a value can't be written, as the file's encoding has no such character, and what to do. */
const unfitText = (name: string, encoding: string, char: string) =>
	vscode.l10n.t(
		'{name} is saved in {encoding}, which has no “{char}”. Click the encoding in the status bar, pick Save with Encoding and UTF-8, then change the value again.',
		{ name, encoding, char }
	);

/**
 * Holds the size past which VS Code gives no extension a file's text document (its "Files above
 * 50MB cannot be synchronized with extensions").
 */
const SYNC_LIMIT = 50 * 1024 * 1024;

/**
 * Writes a change into a file too large for a text document, at once. A UTF-8 file on this machine
 * changes where it is (writeInPlace). Any other is read as the viewer reads it, changed, and written
 * back whole in the encoding it was read as. Nothing is written where the text no longer holds `was`
 * there. Resolves to why nothing was written, or undefined once done.
 */
async function writeBytesRange(
	uri: vscode.Uri,
	c: { start: number; end: number; text: string; was: string }
): Promise<string | undefined> {
	const name = fileName(uri);
	const changed = vscode.l10n.t(
		'{name} changed since the preview read it. Change the value again.',
		{ name }
	);
	// A file on this machine in UTF-8 changes where it is, never read whole (writeInPlace).
	if (uri.scheme === 'file') {
		const done = await writeInPlace(uri.fsPath, c);
		if (done === 'written') return undefined;
		if (done === 'changed') return changed;
	}
	const bytes = await readBytes(uri);
	const decoded = decodeBytes(bytes, vscode.env.language);
	const { text } = decoded;
	if (text.slice(c.start, c.end) !== c.was) return changed;
	const saved = encodeForSave(
		text.slice(0, c.start) + c.text + text.slice(c.end),
		{ name, decoded, bytes },
		{ edited: { from: c.start, to: c.start + c.text.length } }
	);
	if (!saved.bytes) return unfitText(name, saved.encoding, saved.missing);
	await vscode.workspace.fs.writeFile(uri, saved.bytes);
	return undefined;
}

/**
 * Reads a file's bytes as the webview is sent them: VS Code reads a Node Buffer, whose toJSON would
 * send a list of numbers; a plain view over its memory (an ArrayBuffer, never shared) goes as binary.
 */
async function readBytes(uri: vscode.Uri): Promise<Uint8Array<ArrayBuffer>> {
	const b = await vscode.workspace.fs.readFile(uri);
	return new Uint8Array(b.buffer as ArrayBuffer, b.byteOffset, b.byteLength);
}

/**
 * Returns what `read` makes of the file, else an untitled or unsaved editor's text, else why it can't be
 * read: gone from disk, or locked.
 */
async function readOrWhy<T>(
	uri: vscode.Uri,
	read: (uri: vscode.Uri) => Promise<T>
): Promise<{ text: T | string } | { error: string }> {
	try {
		return { text: await read(uri) };
	} catch (e) {
		const open = vscode.workspace.textDocuments
			.find((d) => same(d.uri, uri))
			?.getText();
		return open === undefined ? { error: messageOf(e) } : { text: open };
	}
}

/** Reads a saved file's bytes as they are (the webview decodes them), as readOrWhy reads. */
const readSaved = (uri: vscode.Uri) => readOrWhy(uri, readBytes);

/**
 * Reads what the preview shows of a file: an open editor's text where it has unsaved changes, so
 * the preview follows what's typed and its places are the editor's; else the file's bytes.
 */
async function readShown(
	uri: vscode.Uri
): Promise<{ text: Uint8Array<ArrayBuffer> | string } | { error: string }> {
	const unsaved = unsavedText(uri);
	return unsaved === undefined ? readSaved(uri) : { text: unsaved };
}

/** Takes the start of a file, enough for the schema it names (namedSchema). */
const head = (text: string | Uint8Array) =>
	typeof text === 'string' ? text : decodeStart(text, 4 * SCHEMA_WITHIN);

/**
 * Saves to options: makes the edits to the aui file as an editor edit, so Undo takes them back and
 * an open editor shows them, then saves it. A file with unsaved changes of its own is left unsaved:
 * saving would save those too. Returns true once saved.
 */
async function writeAui(uri: vscode.Uri, edits: AuiEdit[]): Promise<boolean> {
	if (!(await exists(uri)))
		await vscode.workspace.fs.writeFile(uri, new Uint8Array());
	const doc = await openAsRead(uri);
	const dirty = doc.isDirty;
	const before = doc.getText();
	const after = editAui(before, edits);
	const name = fileName(uri);
	const why = auiUneditable(before);
	if (why && 'parseErrorAt' in why) {
		const at = doc.positionAt(why.parseErrorAt);
		const open = vscode.l10n.t('Open');
		inBackground(
			vscode.window
				.showWarningMessage(
					vscode.l10n.t(
						"Arbitrary UI: couldn't save the view because {name} has invalid JSON on line {line}. Fix it, then save again.",
						{ name, line: at.line + 1 }
					),
					open
				)
				.then((picked) =>
					picked === open
						? vscode.window.showTextDocument(doc, {
								selection: new vscode.Range(at, at)
							})
						: undefined
				)
		);
		return false;
	}
	if (why) {
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				"Arbitrary UI: couldn't save the view: {name} isn't a JSON object. Fix it, then save again.",
				{ name }
			)
		);
		return false;
	}
	// The file already says what the edits would write.
	if (after === before) return true;
	if (!(await replaceText(doc, after))) {
		vscode.window.showWarningMessage(
			vscode.l10n.t("Arbitrary UI: couldn't write the view into {name}.", {
				name
			})
		);
		return false;
	}
	if (dirty) {
		vscode.window.showInformationMessage(
			vscode.l10n.t(
				'Arbitrary UI: the view is in {name}, which has unsaved changes; save it to see them in the preview.',
				{ name }
			)
		);
		return false;
	}
	return doc.save();
}

/** Reads a sidecar's text, in the encoding it is in; undefined if it can't be read. */
async function readText(uri: vscode.Uri): Promise<string | undefined> {
	const read = await readOrWhy(uri, fileText);
	return 'text' in read ? read.text : undefined;
}

/** Reads a sidecar's bytes, for core to decode (FolderReader); undefined if it can't be read. */
async function readSidecar(uri: vscode.Uri): Promise<Uint8Array | undefined> {
	const read = await readSaved(uri);
	if (!('text' in read)) return undefined;
	const { text } = read;
	return typeof text === 'string' ? new TextEncoder().encode(text) : text;
}

/**
 * Reads a compared file as the web app reads files opened together, or why it can't be read: text in
 * the encoding it is in (a BOM, UTF-8, else the likeliest), a file a plugin opens from its bytes (a
 * workbook) as the document it makes, as JSON, under `name` (an image's document names its file), with what
 * it states about how it shows.
 */
const readDataOrWhy = (uri: vscode.Uri, name: string) =>
	readOrWhy(uri, async (u) => {
		const bytes = await readBytes(u);
		const modified = await modifiedOf(u);
		const read = await readFile(
			new File([bytes], name, { lastModified: modified }),
			undefined,
			vscode.env.language,
			// A comparison takes every item: compared in part, a part would stand for the file.
			{ whole: true }
		);
		return {
			text: read.decoded.text,
			auiOptions: read.auiOptions,
			...(read.leftOut && { notShown: read.leftOut }),
			fromBytes: !!read.value,
			modified
		};
	});

/** Finds when a file last changed, in ms, or 0 where its file system doesn't say (see readFile). */
const modifiedOf = (uri: vscode.Uri) =>
	vscode.workspace.fs.stat(uri).then(
		(s) => s.mtime,
		() => 0
	);

/**
 * Names which version of a file an address stands for, where it says: the file on disk, or one Git
 * keeps (the last commit, what is staged, a commit by the start of its hash). In a diff of unstaged
 * changes Git's side is what is staged, or the last commit where nothing is: "Before" says either.
 */
function versionOf(uri: vscode.Uri): string | undefined {
	if (uri.scheme === 'file') return vscode.l10n.t('Working tree');
	if (uri.scheme !== 'git') return undefined;
	let ref: unknown;
	try {
		({ ref } = JSON.parse(uri.query) as { ref?: unknown });
	} catch {
		return undefined;
	}
	if (ref === '~') return vscode.l10n.t('Before');
	if (ref === '') return vscode.l10n.t('Staged');
	if (ref === 'HEAD') return vscode.l10n.t('Last commit');
	if (typeof ref !== 'string') return undefined;
	return /^[0-9a-f]{40}$/.test(ref) ? ref.slice(0, 7) : ref;
}

/** Names compared files so that each is one of a kind (core's distinct-names.ts), by where they are on disk. */
const namesOf = (uris: readonly vscode.Uri[]) =>
	distinctNames(
		uris.map((u) => {
			const { path, authority } = onDisk(u);
			return { path, authority, version: versionOf(u) };
		})
	);

/** Reads those of `uris` that exist, each with its name and where it is, in order. */
async function readNamed(
	uris: vscode.Uri[]
): Promise<{ uri: vscode.Uri; name: string; text: string }[]> {
	const texts = await Promise.all(uris.map(readText));
	return uris.flatMap((u, i) =>
		texts[i] === undefined
			? []
			: [{ uri: u, name: fileName(u), text: texts[i] }]
	);
}

/**
 * Lists where the own aui files of the data files among `uris` can be (`orders.aui.json` beside
 * `orders.json`), but those picked among them.
 */
function ownAuiOf(uris: vscode.Uri[]): vscode.Uri[] {
	return uris.flatMap((u) => {
		const name = fileName(u);
		if (!isDataFile(name)) return [];
		const aui = vscode.Uri.joinPath(u, '..', sidecarNames(name).aui);
		return uris.some((p) => same(p, aui)) ? [] : [aui];
	});
}

/** Holds where data files' folder `aui.json` files can be: the workspace folder they're read from, and every place. */
interface FolderAuiAt {
	root?: vscode.Uri;
	/** Holds the data files' paths from `root`. */
	paths: string[];
	uris: vscode.Uri[];
}

/**
 * Finds where the `aui.json` files for data files at `uris` can be: each file's own folder, inside its
 * workspace folder. Folders above never apply. Outside a workspace folder, none.
 */
function folderAuiOf(uris: vscode.Uri[]): FolderAuiAt {
	const root = vscode.workspace.getWorkspaceFolder(uris[0])?.uri;
	if (!root) return { paths: [], uris: [] };
	const paths = uris.flatMap((u) => pathIn(root, u) ?? []);
	const places = [...new Set(paths.map(folderAuiPath))];
	return {
		root,
		paths,
		uris: places.map((p) => vscode.Uri.joinPath(root, p))
	};
}

/** Gives `uri`'s path from workspace folder `root`, as FolderAui.path names its files; none outside it. */
function pathIn(
	root: vscode.Uri | undefined,
	uri: vscode.Uri
): string | undefined {
	if (
		!root
		|| vscode.workspace.getWorkspaceFolder(uri)?.uri.toString()
			!== root.toString()
	)
		return undefined;
	return uri.path.slice(root.path.replace(/\/$/, '').length + 1);
}

/** Reads the folder `aui.json` files `at` finds (core's readFolderAui). */
const readFolderAuiAt = async (at: FolderAuiAt): Promise<FolderAui[]> =>
	at.root
		? readFolderAui(
				{
					read: (path) => readSidecar(vscode.Uri.joinPath(at.root!, path))
				},
				at.paths
			)
		: [];

/**
 * Reads the folder of the data file `data`, as far as its workspace folder goes (outside one, the
 * folder itself): a schema's `$ref` reaches no further.
 */
function folderOf(data: vscode.Uri): FolderReader {
	const dir = vscode.Uri.joinPath(data, '..');
	return {
		read: (path) => readWithin(data, vscode.Uri.joinPath(dir, path))
	};
}

/** Reads `target`, if it lies in the workspace folder holding `data` (or, outside one, beside it). */
async function readWithin(
	data: vscode.Uri,
	target: vscode.Uri
): Promise<Uint8Array | undefined> {
	// VS Code matches the folder: paths compared as text differ in a drive letter's case.
	const folder = vscode.workspace.getWorkspaceFolder(data);
	const inside = folder
		? vscode.workspace.getWorkspaceFolder(target)?.uri.toString()
			=== folder.uri.toString()
		: same(vscode.Uri.joinPath(target, '..'), vscode.Uri.joinPath(data, '..'));
	return inside ? readSidecar(target) : undefined;
}

/** Lists every preview, comparison and file editor open. */
const openPanels = (): Panel[] => [
	...(preview ? [preview] : []),
	...comparisons.values(),
	...editors
];

/**
 * Tells a preview that just opened to show What's new: the first one after an update that reaches
 * the `whatsNew` setting's threshold (core's `changelog/whats-new.ts`). Stores the running version
 * before it answers, at once in memory, so the next preview, a reload or another window shows nothing.
 */
function whatsNew(
	context: vscode.ExtensionContext
): { since: string; version: string } | undefined {
	const version = (context.extension.packageJSON as { version: string })
		.version;
	const check = checkWhatsNew(
		context.globalState.get(SEEN_VERSION) ?? seenInTests(context),
		version,
		whatsNewAfter(
			vscode.workspace
				.getConfiguration('arbitraryUi')
				.get<string>('whatsNew', 'minor')
		)
	);
	if (check.store)
		inBackground(context.globalState.update(SEEN_VERSION, check.store));
	return check.since ? { since: check.since, version } : undefined;
}

/**
 * Gives the UI tests a version seen before, so a fresh profile acts as an update: only for a
 * development or test run, never the installed extension.
 */
const seenInTests = (context: vscode.ExtensionContext) =>
	context.extensionMode === vscode.ExtensionMode.Production
		? undefined
		: process.env.ARBITRARY_UI_SEEN_VERSION;

/** Reads what previews keep for the next one (see ToHost's `keep`). */
function keptOf(context: vscode.ExtensionContext): Record<string, string> {
	return context.globalState.get<Record<string, string>>(KEPT_STATE) ?? {};
}

function html(
	webview: vscode.Webview,
	assets: vscode.Uri,
	kept: Record<string, string>
): string {
	const nonce = crypto.randomUUID().replaceAll('-', '');
	const asset = (name: string) =>
		webview.asWebviewUri(vscode.Uri.joinPath(assets, name));
	const csp = webviewCsp(webview.cspSource, nonce);
	return `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<meta http-equiv="Content-Security-Policy" content="${csp}" />
		<!-- Media from the web never names the page that loads it: audio and video have no referrerpolicy of their own. -->
		<meta name="referrer" content="no-referrer" />
		<meta name="viewport" content="width=device-width, initial-scale=1" />
		<link rel="stylesheet" href="${asset('webview.css')}" />
	</head>
	<body data-kept="${escapeHtml(stringify(kept))}">
		<div id="app"></div>
		<script type="module" nonce="${nonce}" src="${asset('webview.js')}"></script>
	</body>
</html>`;
}
