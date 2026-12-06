<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	import { isCodeFile } from '@arbitrary-ui/core/infer/wire';
	import type { EditorLanguage } from '#web/editor/languages.ts';
	import { exampleFile } from '#web/example-files.ts';
	import PrintedName from '@arbitrary-ui/viewer/render/PrintedName.svelte';
	import CodeEditor from '#web/editor/CodeEditor.svelte';
	import EditorTabs from './EditorTabs.svelte';
	import FreezeReport from './FreezeReport.svelte';
	import LicenseNotice from './LicenseNotice.svelte';
	import { devFiles } from './dev-files';
	import StatusBar from './StatusBar.svelte';
	import FilesPane from './FilesPane.svelte';
	import HeaderName from './HeaderName.svelte';
	import CursorPlace from './CursorPlace.svelte';
	import AuiPane from './AuiPane.svelte';
	import EditorIntro from './EditorIntro.svelte';
	import { auiStarters, cssStarters } from './editor-starters.ts';
	import RestoringBanner from './RestoringBanner.svelte';
	import DiskNotices from './DiskNotices.svelte';
	import SkippedFiles from './SkippedFiles.svelte';
	import SidecarProblems from './SidecarProblems.svelte';
	import ExportMenu from './ExportMenu.svelte';
	import LayoutMenu from './LayoutMenu.svelte';
	import { FileOnDisk } from './file-on-disk.svelte.ts';
	import { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
	import {
		ViewEdits,
		type SaveView
	} from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
	import DocumentBars from '@arbitrary-ui/viewer/document/DocumentBars.svelte';
	import DocumentBody from '@arbitrary-ui/viewer/document/DocumentBody.svelte';
	import { sourceAt } from '@arbitrary-ui/core/input/combined-source';
	import { ShownDoc } from './shown-doc.svelte.ts';
	import { visitStart } from './visit-start.ts';
	import { filesToShow, type Content } from './files-to-show.ts';
	import { followLink } from './follow-link.ts';
	import {
		cssSuggester,
		explainAt,
		keySuggester,
		shapeOf,
		problemMarks
	} from './editor-help.ts';
	import type { SchemaErrors } from '@arbitrary-ui/viewer/render/schema-index';
	import { Exporting, type Compared } from './exporting.svelte.ts';
	import { syncAddress } from './address-sync.svelte.ts';
	import { WaitingLink } from './waiting-link.svelte.ts';
	import { glider } from './glide.ts';
	import { heldModifier, typingIn } from './shortcuts.ts';
	import { Folders } from './folders.svelte.ts';
	import { HOME_FOLDER } from './folder-view';
	import DeleteDialog from './DeleteDialog.svelte';
	import SchemaMadeBar from './SchemaMadeBar.svelte';
	import {
		examples,
		exampleGroups,
		loadExample,
		type LoadedExample
	} from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	import {
		fieldNamesOf,
		parseAui,
		readAui,
		sameAui,
		type Path
	} from '@arbitrary-ui/core/infer/aui';
	import {
		editAui,
		withAuiEdits,
		type AuiEdit
	} from '@arbitrary-ui/core/infer/aui-edit';
	import {
		resolvedLanguage,
		type PlainKey
	} from '@arbitrary-ui/core/i18n/index';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { extensionOf } from '@arbitrary-ui/core/input/file-name';
	import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
	import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
	import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
	import { comparisonAuiName } from '@arbitrary-ui/core/input/sidecar';
	import { countCompareRules } from '@arbitrary-ui/core/input/rules-files';
	import { exampleFromLink, exampleLink } from '@arbitrary-ui/core/examples';
	import { resolve } from '$app/paths';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
	import {
		locate,
		pathAt,
		type TextFormat,
		type TextRange
	} from '@arbitrary-ui/core/infer/locate';
	import { altClickedValue } from '@arbitrary-ui/viewer/source';
	import type { Reveal } from '@arbitrary-ui/viewer/render/context';
	import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
	import {
		readAs,
		readFile,
		readFiles,
		uncertain,
		type ReadFile
	} from '@arbitrary-ui/core/input/decode';
	import { receiveFromExtension } from '@arbitrary-ui/core/input/handoff';
	import {
		load,
		loadJson,
		oneOf,
		remove,
		save,
		trySave
	} from '@arbitrary-ui/core/input/storage';
	import { pageTitle } from '@arbitrary-ui/viewer/export/page';
	import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
	import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import { toast } from '@arbitrary-ui/viewer/render/toast';
	import { License } from '#web/license.svelte.ts';
	import changelogText from '../../../../../CHANGELOG.md?raw';
	import ChangelogDialog from '#web/changelog/ChangelogDialog.svelte';
	import { parseChangelog } from '#web/changelog/changelog.ts';
	import { ChangelogSeen } from '#web/changelog/changelog-seen.svelte.ts';
	import { sayUnhandledFailures } from '#web/say-unhandled.ts';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
	import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
	import SettingsPage from './SettingsPage.svelte';
	import Outline from '@arbitrary-ui/viewer/render/diagram/Outline.svelte';
	import DocumentStructure from '@arbitrary-ui/viewer/render/diagram/DocumentStructure.svelte';
	import { formatCount, formatList } from '@arbitrary-ui/core/i18n/intl';
	import {
		DocumentFind,
		type FindScope
	} from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
	import ExampleChangedBar from './ExampleChangedBar.svelte';
	import Banner from './Banner.svelte';
	import EncodingNotice from './EncodingNotice.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import {
		Workspace,
		isCurrent,
		supported,
		type Current,
		type Loaded,
		type Sidecar
	} from '#web/workspace/workspace.svelte.ts';
	import {
		MAX_DEPTH,
		MAX_FILES,
		openDrop,
		takeDrop,
		type Drop
	} from '#web/workspace/drop.ts';
	import {
		DEFAULT_ROWS,
		DEFAULT_SPLIT,
		withJumpTarget,
		withDocument,
		withEditorForEmpty,
		withFiles,
		documentInFilesPlace,
		docked,
		initialLayout,
		storedLayout,
		type Pane
	} from './pane-layout.ts';
	import { keepLayout } from './keep-layout.svelte.ts';
	import {
		type Address,
		readAddress,
		type FolderFile,
		type ViewState
	} from './address.ts';
	import LinkedFileBar from './LinkedFileBar.svelte';

	// Loads the app's examples and the shipped plugins'.
	const pluginExamples = Object.values(shippedExamples).flat();
	const allExamples = examples(pluginExamples);
	const groups = exampleGroups(pluginExamples);

	/** Lists the editor's tabs: the data, and the files beside it. */
	const TAB_IDS = ['data', 'aui', 'css', 'schema'] as const;
	type Tab = (typeof TAB_IDS)[number];
	/** Holds an editor pane: the tab it shows and its editors, one per tab. */
	class Editors {
		tab = $state<Tab>('data');
		of: Partial<Record<Tab, CodeEditor>> = $state({});
		constructor(tab: Tab) {
			this.tab = tab;
		}
	}
	onMount(sayUnhandledFailures);

	const STORE = {
		text: 'arbitrary-ui:text',
		auiText: 'arbitrary-ui:aui',
		auiAround: 'arbitrary-ui:aui-around',
		css: 'arbitrary-ui:css',
		tab2: 'arbitrary-ui:tab-2',
		example: 'arbitrary-ui:example',
		split: 'arbitrary-ui:split',
		tab: 'arbitrary-ui:tab',
		current: 'arbitrary-ui:current',
		optionReference: 'arbitrary-ui:option-reference'
	};

	/** localStorage holds ~5 MB per origin; bigger documents are not persisted. */
	const MAX_SAVED_CHARS = 2_000_000;

	/** Holds what the address names: the file to open and the layout to show it in (see address.ts). */
	const address = readAddress(location.search);
	/** Says what the visit opens first: what the address links to, else what showed last. */
	const start = visitStart(
		address,
		location.search,
		{ text: load(STORE.text), exampleId: load(STORE.example) },
		allExamples
	);
	let text = $state(start.text ?? '');
	let auiText = $state(load(STORE.auiText) ?? '');
	let css = $state(load(STORE.css) ?? '');
	/** The screen is wide enough for panes side by side. */
	const wideQuery = matchMedia('(min-width: 768px)');
	let wide = $state(wideQuery.matches);
	wideQuery.addEventListener('change', (e) => (wide = e.matches));
	// A link's layout shows for this visit; the reader's own stays kept (see keepLayout).
	const initial = initialLayout(storedLayout(), wideQuery.matches, address);
	/** Holds the main area's two panes: left and right, or top and bottom. */
	let panes = $state(initial.panes);
	/** Says whether the panes are one above the other rather than side by side. */
	let stackedChoice = $state(initial.stacked);
	const stacked = $derived(stackedChoice || !wide);

	/** Gives the keyboard to the line between the main area's panes (Alt+R), where there is one. */
	function focusSplitter(): boolean {
		const line = splitterEl();
		line?.focus();
		return !!line;
	}

	/** Remembers the pane the reader last clicked or focused in: the one the splitter's keys move. */
	let workedIn: 0 | 1 = 1;

	/**
	 * Docks the pane the reader last worked in at a side, from the arrow keys across the splitter: one
	 * above the other become side by side, and the reverse, that pane `before` (left, or on top) or
	 * `after`. It stays the one moved, so Right, Down, Left, Up take it round the window. The new
	 * splitter keeps the keyboard. A narrow window has only one way.
	 */
	function dock(side: 'before' | 'after') {
		if (!wide) return;
		const to = docked(panes, workedIn, side);
		// The panes glide to their new places: each keeps its element, so a name on it carries over.
		const at = (slot: number) =>
			mainEl.querySelector<HTMLElement>(`:scope > .${SLOT[slot]}`);
		// The splitter isn't named: morphing a line across into a line down would stretch it over the
		// middle of the window. It fades into its new place with the rest of the page.
		glide(
			[
				[at(workedIn), 'au-pane-moved'],
				[at(1 - workedIn), 'au-pane-other']
			],
			async () => {
				panes = to.panes;
				workedIn = to.workedIn;
				stackedChoice = !stacked;
				await tick();
				focusSplitter();
			}
		);
	}
	const glide = glider();

	/** Finds the line between the main area's panes, where there is one. */
	const splitterEl = () =>
		mainEl?.querySelector<HTMLElement>(':scope > [role=separator]') ?? null;

	/** Holds the reader's files and folders on disk. */
	const ws = new Workspace();
	/** Holds the license key, from the settings or a file beside a self-hosted copy, and its check. */
	const license = new License();
	onMount(() => inBackground(license.start()));
	/** Holds what changed in each version, and which of it this browser has shown. */
	const changelog = new ChangelogSeen(parseChangelog(changelogText));
	/** Holds the version seen before the What's new dialog opened; unset while it is closed. */
	let changesSince = $state<{ since: string | null }>();
	/** Holds what the editor's text reads as. */
	const parsed = new DocumentState();
	/** Holds what belongs to the document shown: the files it came from, its example, its names. */
	const shown = new ShownDoc(ws, allExamples, parsed, start.example);
	/**
	 * The document is that text, made from the files' tags: it exists only as a preview. Editing
	 * the text changes nothing in the files, so no Data tab; the main area shows the preview alone,
	 * and the reader's panes come back with the next document.
	 */
	const madeFromFiles = $derived(
		shown.aboutOpened !== undefined && text === shown.aboutOpened
	);
	/** Says a file is open and empty: there is nothing to show but its text, and nothing to do but write it. */
	const emptyFile = $derived(
		(!!ws.current || shown.opened.length > 0)
			&& !shown.fromBytes
			&& !text.trim()
	);
	/**
	 * Picks the panes as arranged: the reader's; for a document made from files, whose text means
	 * nothing to edit, the preview in place of the document's other panes, Files kept; for an empty
	 * file, the editor. Neither is kept as the reader's layout.
	 */
	const arranged = $derived.by((): [Pane, Pane] => {
		if (emptyFile) return withEditorForEmpty(panes);
		if (!madeFromFiles) return panes;
		if (!panes.includes('files')) return ['none', 'preview'];
		return panes.map((p) => (p === 'files' ? p : 'preview')) as [Pane, Pane];
	});
	/** Holds the pane filling the window (the status bar's button), the top bar and the other pane put away. */
	let filled = $state<0 | 1>();
	/** Picks the panes as shown: as arranged, or the one filling the window alone. */
	const shownPanes = $derived.by((): [Pane, Pane] => {
		if (filled === undefined || arranged[filled] === 'none') return arranged;
		return arranged.map((p, i) => (i === filled ? p : 'none')) as [Pane, Pane];
	});
	/** Fills the window with the pane last worked in (the one showing, on a phone), or restores the rest. */
	function fill() {
		if (filled !== undefined) filled = undefined;
		else
			filled =
				arranged[workedIn] === 'none' ? ((1 - workedIn) as 0 | 1) : workedIn;
	}
	/** Brings Files into view, where a folder opens: beside the document, or in its place on a phone. */
	function showFilesPane() {
		panes = withFiles(panes, !wide, workedIn);
		inFiles = true;
	}
	/** Brings the document into view, where one opens: beside Files, or in its place on a phone. */
	const showDocumentPane = () => (panes = withDocument(panes, !wide, workedIn));
	/** Brings the open document into view and makes it what the reader is at, as opening it would. */
	function showOpenDocument() {
		showDocumentPane();
		inFiles = false;
	}
	const both = $derived(!shownPanes.includes('none'));
	/** Lays out the main area's rows or columns: two panes with the splitter between, or one. */
	const grid = $derived.by(() => {
		if (!both) return 'one';
		return stacked ? 'stacked' : 'side';
	});
	/** Places a pane: the first before the splitter, the second after it. */
	const SLOT = ['slot-1', 'slot-3'];
	const editors = new Editors(oneOf<Tab>(load(STORE.tab), TAB_IDS, 'data'));
	/** Holds the second editor pane, when both panes are editors. */
	const editors2 = new Editors(
		oneOf<Tab>(
			load(STORE.tab2),
			TAB_IDS,
			editors.tab === 'data' ? 'aui' : 'data'
		)
	);
	/** Holds the picked example's own options, to tell the reader's changes from them and to reset to. */
	let exampleOptions = $state<string>();
	/** Names where an example's options, as this browser changed them, are kept: they come back with it. */
	const exampleOptionsKey = (id: string) => `arbitrary-ui:example-aui:${id}`;

	/** Remembers the last text put in the editor whole, by opening an example or a file rather than typing. */
	let arrived = $state<string>();
	/** Holds the options that came with it: they apply as it shows, not after the typing pause. */
	let arrivedOptions: string | undefined;
	/** Holds the data's JSON Schema, from beside it (see schemaOptions). */
	let schemaText = $state('');
	/** Names where the schema was read, by path from the data's folder; unset, `name.schema.json`. */
	let schemaPath = $state<string>();
	/** Holds the files its `$ref`s reach, by path from its folder. */
	let schemaRefFiles = $state.raw<Record<string, string>>({});
	/**
	 * Holds the aui files that apply around the data's own, read only here: its folders' `aui.json`, and
	 * what the own aui files of files opened together say of their parts.
	 */
	let auiAround = $state.raw<Pick<Content, 'folderAui' | 'parts'>>(
		loadJson(STORE.auiAround, isPlainObject, {})
	);
	$effect(() => save(STORE.auiAround, JSON.stringify(auiAround)));

	/**
	 * Returns an example's text as the editor will hold it: without a byte-order mark (a spreadsheet's CSV
	 * starts with one), which the editor drops, so the example would read as edited away.
	 */
	const editorText = (s: string) => s.replace(/^\uFEFF/, '');

	/** Puts `c` in the editors whole: what isn't in it is empty, not left from before. */
	function showContent(c: Content) {
		arrived = c.text;
		text = c.text;
		auiText = c.auiText ?? '';
		arrivedOptions = auiText;
		css = c.css ?? '';
		auiAround = {
			...(c.folderAui && { folderAui: c.folderAui }),
			...(c.parts && { parts: c.parts })
		};
		schemaText = c.schema ?? '';
		schemaPath = c.schemaPath;
		schemaRefFiles = c.schemaFiles ?? {};
	}

	/**
	 * Names the example last asked for, until it shows or something else opens: an earlier one whose
	 * files load later is dropped, not shown over what opened since (see pickExample).
	 */
	let examplePicked = '';

	/**
	 * Forgets what belonged to the document shown before something else opens: its files, example,
	 * name, and the banners about them. Leaves `ws.current` to the caller, as `ws.load` sets it.
	 */
	function forgetShown() {
		// Whatever opens now wins over an example still loading.
		examplePicked = '';
		shown.forget();
		onDisk.forget();
		parsed.opened();
		carriedEdits = [];
		showDocumentPane();
		inFiles = false;
	}

	function apply(l: LoadedExample) {
		shown.comparison = l.files && {
			files: l.files,
			text: l.text,
			auiText: l.auiText
		};
		shown.guessed = [];
		const body = editorText(l.text);
		shown.loadedText = body;
		showContent({ ...l, text: body });
		exampleOptions = l.auiText;
		auiText =
			(shown.exampleId && load(exampleOptionsKey(shown.exampleId)))
			|| l.auiText;
		arrivedOptions = auiText;
		shown.documentOptions = l.documentOptions;
	}

	if (start.example && start.loadsExample) {
		const first = (examplePicked = start.example.id);
		loadExample(start.example).then(
			(l) => {
				// A file from disk opened meanwhile, from the last visit, or the extension handed one over;
				// or another example, picked before this one loaded.
				if (ws.current || start.handedOff || examplePicked !== first) return;
				examplePicked = '';
				if (start.text === null) apply(l);
				else {
					shown.loadedText = editorText(l.text);
					exampleOptions = l.auiText;
				}
				// A first visit opens on Files alone: the example joins it, as one opened from there does.
				showDocumentPane();
			},
			() => toast(t('app.exampleLoadFailed'), undefined, { tone: 'error' })
		);
	}

	/** Names the extension a text saved as a new file takes, by what it reads as. */
	const SAVED_EXTENSION: Record<TextFormat, string> = {
		json: 'json',
		yaml: 'yaml',
		toml: 'toml',
		csv: 'csv',
		log: 'log',
		markdown: 'md',
		xml: 'xml'
	};
	/**
	 * Saves text no file holds (pasted, an example) as a new file where the reader picks, then opens
	 * that file, so the next Ctrl+S saves to it.
	 */
	async function saveAsNew() {
		const name = `${shown.exampleId || 'data'}.${SAVED_EXTENSION[parsed.format]}`;
		const at = await ws.saveNew(text, name);
		if (at) await openDoc(at);
	}

	/** Shows a file from disk, with the options and CSS beside it. */
	async function openDoc(at: Current) {
		const d = await ws.load(at);
		if (!d) return;
		forgetShown();
		shown.skippedFiles = d.unreadable ?? [];
		showLoaded(d);
		editors.tab = 'data';
	}

	/** Opens a file in the open document's folder from a link, at the heading it names. */
	async function openLinked(id: string, path: string, fragment?: string) {
		await openDoc({ id, path });
		shown.linkedHeading = fragment ? { fragment } : undefined;
	}

	/** Shows the open file as read from disk: on opening it, and again when it changed there. */
	function showLoaded(d: Loaded) {
		shown.readFromBytes(d.file);
		shown.guessed = d.file && uncertain(d.file.decoded) ? [d.file] : [];
		onDisk.read(d);
		showContent(d);
	}

	/** Keeps the open file in step with its copy on disk. */
	const onDisk = new FileOnDisk(ws, {
		text: () => text,
		show: showLoaded,
		guessed: (files) => (shown.guessed = files)
	});

	// The file open last time opens again, read fresh from disk, when the browser still allows it.
	// Read before the effect below runs, which clears it while nothing is open yet.
	const lastFile = loadJson(STORE.current, isCurrent, null);
	// Until the last visit's folders and file are back, say so rather than show nothing opened.
	let restoring = $state(true);
	/** Offers to go on without what's still restoring, once it has taken long enough to be stuck. */
	let restoreSkippable = $state(false);
	/** Sets how long the restore runs before the reader may skip the rest, in ms. */
	const SKIP_AFTER = 3000;
	onMount(() => {
		const offerSkip = setTimeout(() => (restoreSkippable = true), SKIP_AFTER);
		/** Opens `text` as the document, in place of what was open: pasted, or handed over by the extension. */
		const openText = (text: string) => {
			ws.current = undefined;
			forgetShown();
			showContent({ text });
			editors.tab = 'data';
		};
		const stop = receiveFromExtension(
			(h) => openText(h.text),
			() => toast(t('app.handoffUnreadable'), undefined, { tone: 'error' })
		);
		// Pasted anywhere but into a field, the text opens as the document, as a dropped file does.
		const onPaste = (e: ClipboardEvent) => {
			const at = e.target instanceof Element ? e.target : null;
			if (
				at?.closest(
					'input, textarea, [contenteditable]:not([contenteditable="false"])'
				)
			)
				return;
			const pasted = e.clipboardData?.getData('text/plain') ?? '';
			if (!pasted.trim()) return;
			e.preventDefault();
			openText(pasted);
		};
		document.addEventListener('paste', onPaste);
		// The home page shows at once; the opened folders join it as they list.
		if (start.home) folders.showHome();
		// A link to the settings opens them over it.
		if (start.home && address.settings) folders.showSettings();
		// The launch that opened the page waits in the queue until this takes it; later ones come here too.
		window.launchQueue?.setConsumer(({ files }) =>
			inBackground(openLaunched(files))
		);
		inBackground(
			(async () => {
				await ws.init();
				// The reader may have opened something while the folders were listing: keep it.
				const { linkedFile } = start;
				const waiting =
					linkedFile && !start.handedOff && !ws.current && !shown.opened.length
						? await linkWait.tryOpen(linkedFile)
						: undefined;
				// A link to a folder shows it once the folders are listed.
				if (start.showsPlace) await showAddress(address);
				// A link's file that can't open yet leaves the page as a visit without it opens.
				if (lastFile && start.reopensLast && !ws.current && !shown.exampleId)
					await openDoc(lastFile);
				linkWait.wait(waiting);
				// Dev only: the files the address names with ?devfile=, over whatever came back.
				const dev = await devFiles(location.search);
				if (dev.length) await openFiles(dev);
			})().finally(() => (restoring = false))
		);
		return () => {
			stop();
			document.removeEventListener('paste', onPaste);
			clearTimeout(offerSkip);
		};
	});
	$effect(() => {
		if (ws.current) save(STORE.current, JSON.stringify(ws.current));
		else remove(STORE.current);
	});

	/** Names the open file's folder and path, when it is a file in a remembered folder. */
	const shownInFolder = $derived.by((): FolderFile | undefined => {
		const at = ws.current;
		const o = ws.openedOf(at?.id);
		return at?.path && o?.entry.kind === 'folder'
			? { folder: o.entry.name, file: at.path }
			: undefined;
	});
	/** Holds a link's file in a folder that couldn't open yet, until the reader opens something else. */
	const linkWait = new WaitingLink(ws, openDoc, () =>
		JSON.stringify([ws.current ?? null, shown.exampleId, shown.opened.length])
	);

	/**
	 * Shows the example once its files are loaded, its name and text together. Its name set first
	 * would have the text shown meanwhile, the last document's, read under it: a parse error for a
	 * frame. The last document stays until then.
	 */
	async function pickExample(id: string) {
		const e = allExamples.find((x) => x.id === id);
		if (!e) return;
		examplePicked = id;
		try {
			const l = await loadExample(e);
			if (examplePicked !== id) return;
			ws.current = undefined;
			forgetShown();
			shown.exampleId = id;
			shown.besideExample = e;
			apply(l);
		} catch {
			if (examplePicked === id)
				toast(t('app.exampleLoadFailed'), undefined, { tone: 'error' });
		}
	}

	let dropping = $state(false);
	let fileInput: HTMLInputElement;

	async function openFiles(list: FileList | File[], folder?: string) {
		const { read, unreadable } = await readFiles(list, ws.textLocale);
		showFiles(await wholeWhenTogether(read), unreadable, folder);
	}

	/**
	 * Reads whole the files read in part (a big Parquet file's first rows) when several open
	 * together: compared or combined, a part would stand for the file with nothing saying so.
	 */
	const wholeWhenTogether = (read: ReadFile[]) =>
		read.length < 2
			? read
			: Promise.all(
					read.map((f) =>
						f.part && f.file
							? readFile(f.file, undefined, ws.textLocale, { whole: true })
							: f
					)
				);

	/** Reads the shown file whole, where it showed only its first items, and shows all of them. */
	async function readWhole() {
		const file = shown.partOf?.file;
		if (!file) return;
		const read = await readFile(file, undefined, ws.textLocale, {
			whole: true
		});
		if (shown.partOf?.file !== file) return;
		// Opened or dropped, it shows no text (filesToShow); from a folder, its JSON in the Data tab.
		const opened = shown.aboutOpened !== undefined;
		const shownText = opened ? '' : read.decoded.text;
		if (opened) shown.opened = [read];
		shown.readFromBytes(read, shownText);
		arrived = shownText;
		text = shownText;
	}

	/**
	 * Opens what was dropped: a folder as Open folder opens it, files as Open files… does; where the
	 * browser can't keep them, read once, and a folder's files said to be, with what its limits
	 * left out.
	 */
	async function openDropped(drop: Drop) {
		const opens = await openDrop(ws, drop);
		if (!opens) return;
		if ('open' in opens) await openDoc(opens.open);
		else if ('compare' in opens) {
			const { read, unreadable } = await ws.readFiles(opens.compare);
			showFiles(await wholeWhenTogether(read), unreadable);
		} else {
			const { once, folders, cut } = opens;
			await openFiles(once, folders.length === 1 ? folders[0] : undefined);
			if (!folders.length) return;
			const names = formatList(format.locale, 'conjunction', folders);
			toast(
				cut
					? t('app.droppedFolderCut', {
							names,
							cut,
							n: formatCount(MAX_FILES, format.locale),
							depth: formatCount(MAX_DEPTH, format.locale)
						})
					: t('app.droppedFolderOnce', { names }),
				undefined,
				{ tone: 'warn' }
			);
		}
	}

	/** Reads a shown file again as another encoding. */
	function pickEncoding(name: string, encoding: string) {
		if (ws.current) {
			const f = ws.readAs(encoding);
			if (!f) return;
			shown.guessed = [f];
			onDisk.text = f.decoded.text;
			arrived = f.decoded.text;
			text = f.decoded.text;
			return;
		}
		showFiles(
			shown.opened.map((f) => (f.name === name ? readAs(f, encoding) : f))
		);
	}

	/** Shows files opened or dropped together, as filesToShow decides; where none reads, says why. */
	/** Holds what showFiles showed last, for Back to show files compared again (keepComparison). */
	let lastFilesShown:
		| {
				read: ReadFile[];
				unreadable: SkippedFile[];
				folder?: string;
				folderAui?: FolderAui[];
		  }
		| undefined;
	function showFiles(
		read: ReadFile[],
		unreadable: SkippedFile[] = [],
		folder?: string,
		folderAui?: FolderAui[]
	) {
		const s = filesToShow(read, unreadable, folder, folderAui);
		// Opened as what their bytes are, not their names: said, so a wrong name gets fixed.
		if (s.misnamed.length)
			toast(
				t('app.misnamed', {
					names: formatList(format.locale, 'conjunction', s.misnamed)
				}),
				undefined,
				{ tone: 'warn' }
			);
		if (!('content' in s)) {
			if (s.skipped) shown.skippedFiles = s.skipped;
			return;
		}
		ws.current = undefined;
		forgetShown();
		lastFilesShown = { read, unreadable, folder, folderAui };
		// One file read from its bytes shows as its value and keeps what it states; files compared
		// together don't.
		if (read.length === 1) shown.readFromBytes(read[0], s.content.text);
		shown.opened = s.opened;
		shown.openedFolder = s.openedFolder;
		shown.openedName = s.openedName;
		shown.guessed = s.guessed;
		shown.skippedFiles = s.skipped;
		shown.comparedProblems = s.comparedProblems;
		shown.comparison = s.comparison;
		shown.aboutOpened = s.aboutOpened;
		showContent(s.content);
		editors.tab = 'data';
	}

	/** Shows folders as tables of their files: the home page, the examples, a folder opened. */
	const folders = new Folders(
		ws,
		{
			text: () => text,
			exampleId: () => shown.exampleId,
			nothingOpen: () =>
				!restoring
				&& !examplePicked
				&& !ws.current
				&& !shown.exampleId
				&& !shown.opened.length
				&& !text.trim(),
			closeDocument: () => {
				examplePicked = '';
				shown.forget();
				onDisk.forget();
				parsed.opened();
				text = '';
				remove(STORE.text);
			},
			showFilesPane,
			showDocumentHere: () => (panes = documentInFilesPlace(panes)),
			// A file or example clicked again while it is the document shows it as it is: not read anew,
			// its edits kept, nothing in the top bar going away and coming back.
			openDoc: (at) =>
				ws.current?.id === at.id && ws.current.path === at.path
					? Promise.resolve(showOpenDocument())
					: openDoc(at),
			openExample: (id) => {
				if (id === shown.exampleId && parsed.hasValue)
					return Promise.resolve(showOpenDocument());
				return pickExample(id);
			},
			showFiles,
			pickFiles,
			numberLocale: () => format.locale,
			showChangelog: () => (changesSince = { since: changelog.open() }),
			changelogUnseen: () => changelog.unseen
		},
		groups
	);

	/** Asks for files: one opens, several compare; where the browser can't keep them, read once. */
	async function pickFiles() {
		if (!supported()) return fileInput.click();
		await openPicked(await ws.pickFiles());
	}
	/** Opens remembered files: one as itself, several together. */
	async function openPicked(picked: Current[]) {
		if (picked.length > 1) {
			const { read, unreadable } = await ws.readFiles(picked);
			showFiles(await wholeWhenTogether(read), unreadable);
			shown.compared = picked;
		} else if (picked[0]) await openDoc(picked[0]);
	}
	/** Opens files the system opened with the installed app ("Open with"), as files picked here are. */
	async function openLaunched(handles: readonly FileSystemHandle[]) {
		const files = handles.filter(
			(h): h is FileSystemFileHandle => h.kind === 'file'
		);
		if (files.length) await openPicked(await ws.addFiles(files));
	}

	/**
	 * Shows what Back or Forward lands on: its place, then where you were in its panes when you jumped
	 * from it (`view`), else the value it was a jump to (`at`).
	 */
	async function showAddress(a: Address, view?: ViewState) {
		await showPlace(a);
		const kept =
			view?.comparison === undefined
				? undefined
				: keptComparisons.get(view.comparison);
		if (kept && shown.comparison !== kept.comparison) reopenComparison(kept);
		at = a.at && { path: a.at, name: shown.shownName };
		if (!view && !a.at) return;
		if (view) panes = view.panes;
		else if (a.panes) panes = a.panes;
		await tick();
		// The panes just put back draw their document first.
		await new Promise(requestAnimationFrame);
		if (view) restoreView(view);
		else if (a.at) revealAt(a.at);
	}

	/**
	 * Shows the place an address names: the folder in Files, then the document (an example, a file in
	 * a folder), which a phone shows in Files' place; the home page where it names neither.
	 */
	async function showPlace(a: Address) {
		if (a.settings) return folders.showSettings();
		const inFiles = !!a.place && (await folders.showPlace(a.place));
		// The document named open already (Back to it beside Files, Forward to it on a phone) shows again
		// as it is, not read anew.
		const e = a.example && exampleFromLink(allExamples, a.example);
		if (e) {
			if (e.id === shown.exampleId) showDocumentPane();
			else {
				await pickExample(e.id);
			}
			return;
		}
		if (a.inFolder) {
			const open = shownInFolder;
			if (open?.folder === a.inFolder.folder && open.file === a.inFolder.file)
				showDocumentPane();
			else await linkWait.open(a.inFolder);
			return;
		}
		if (!inFiles) folders.showHome();
	}

	const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

	/** Source code shows as its text: the editor neither colors it as data nor formats it as JSON. */
	const codeFile = $derived(!!shown.dataName && isCodeFile(shown.dataName));
	/** Picks what the data editor colors the text as. */
	const dataLanguage = $derived.by((): EditorLanguage => {
		if (codeFile) {
			const ext = shown.dataName && extensionOf(shown.dataName);
			return ext === 'css' || ext === 'sql' ? ext : 'plaintext';
		}
		return parsed.format === 'json'
			|| parsed.format === 'yaml'
			|| parsed.format === 'toml'
			|| parsed.format === 'xml'
			|| parsed.format === 'markdown'
			|| parsed.format === 'csv'
			? parsed.format
			: 'plaintext';
	});

	/** A pane on a document made from files shows the aui file for Data; its choice comes back after. */
	const tabOf = (pane: Editors): Tab =>
		madeFromFiles && pane.tab === 'data' ? 'aui' : pane.tab;

	/**
	 * Holds the reader's display settings: the viewer package keeps them, as it does for the extension's
	 * panels. Made before the first parse, which reads a table's cells by them.
	 */
	const display = new DisplaySettings();
	display.apply();

	/** Reads `src` as the document; a long markdown text checked first reads the editor's text by then. */
	function parse(src: string) {
		parsed.readText(
			{
				text: src,
				name: shown.dataName,
				fromBytes: shown.fromBytes,
				options: { missing: display.missing }
			},
			() => parse(text)
		);
	}
	// The reader's words for a missing value change what a table's cells read as: read the text again
	// when they change, not when the page starts (it has just read it).
	let readWith = display.missingText;
	$effect(() => {
		const words = display.missingText;
		if (words === readWith) return;
		readWith = words;
		untrack(() => parse(text));
	});
	// A file opened from its bytes shows no text (filesToShow): another such file, or the same one
	// read whole, leaves the text '' as it was, so its document is read when it changes, not the text.
	$effect(() => {
		if (shown.fromBytes) untrack(() => parse(text));
	});

	/**
	 * Goes up a folder on Backspace in the Files pane, as a file manager does; not while typing (the
	 * table's search, a filter).
	 */
	function upAFolder(e: KeyboardEvent) {
		if (
			e.key !== 'Backspace'
			|| heldModifier(e) !== 'none'
			|| e.defaultPrevented
			|| !folders.onShow
			|| typingIn(e.target)
		)
			return;
		e.preventDefault();
		folders.up();
	}

	/**
	 * Selects a value Alt+clicked in the data editor, opening the editor if it's hidden. The other panes
	 * follow: a row Alt+clicked in the structure brings its first value into view in the preview,
	 * and a value Alt+clicked anywhere else marks its row in the structure.
	 */
	async function showInEditor(e: MouseEvent) {
		// A document made from files' bytes (a workbook, images) has no text to jump to: no jump, no Back step.
		if (madeFromFiles) return;
		const hit = altClickedValue(e, text, parsed.format, parsed.value);
		if (!hit) return;
		e.preventDefault();
		e.stopPropagation();
		await showHit(hit, e.currentTarget as Element, e.target as Element);
	}

	/**
	 * Shows a value Alt+clicked in a pane (`from`, at `target`) as showInEditor says. In files
	 * compared, it opens the file the value came from, at the value, as VS Code does.
	 */
	async function showHit(
		hit: { path: Path; range: TextRange | undefined },
		from: Element,
		target: Element
	) {
		if (await showInComparedFile(hit.path, from)) return;
		jumped(hit.path, from);
		const fromStructure = !!target.closest('.au-structure');
		if (fromStructure) revealPath(hit.path);
		else pointStructureAt(hit.path);
		// The structure answers the preview or outline where one shows; else, and from anywhere
		// else, the jump goes to the text.
		const answered =
			fromStructure
			&& (shownPanes.includes('preview') || shownPanes.includes('outline'));
		if (hit.range && (shownPanes.includes('editor') || !answered))
			await selectInEditor(hit.range, from);
	}

	/**
	 * Opens the file of files compared that a value at `path` came from, its value selected in the
	 * editor: a file the app remembers as itself, a file dropped as the file read. False where the
	 * value is in no one file (an item of a comparison is in each) or the comparison was edited.
	 */
	async function showInComparedFile(path: Path, from: Element) {
		const c = shown.comparison;
		if (!c?.sources || !c.inputs || c.text !== text) return false;
		const hit = sourceAt({ sources: c.sources }, c.inputs, path);
		if (!hit) return false;
		const remembered = shown.compared.find((at) => ws.nameOf(at) === hit.name);
		const read = shown.opened.find((f) => f.name === hit.name);
		if (!remembered && !read) return false;
		// The comparison is the step Back returns to (keepComparison), the file it opens part of it.
		// Kept before the file replaces it.
		const opening = Promise.withResolvers<void>();
		jumped(hit.path, from, opening.promise);
		try {
			if (remembered) await openDoc(remembered);
			else showFiles([read!]);
		} finally {
			opening.resolve();
		}
		at = { path: hit.path, name: shown.shownName };
		if (hit.range) await selectInEditor(hit.range, from);
		return true;
	}

	/** Finds the pane an element sits in: 0 or 1, as the panes number them. */
	const slotOf = (el: Element | undefined): 0 | 1 | undefined => {
		const slot = el?.closest<HTMLElement>('[data-slot]')?.dataset.slot;
		return slot === '0' || slot === '1' ? (Number(slot) as 0 | 1) : undefined;
	};

	/** Finds the editor pane that shows the data: the second when it already does, else the first. */
	const dataEditors = () =>
		both
		&& panes[1] === 'editor'
		&& editors2.tab === 'data'
		&& editors.tab !== 'data'
			? editors2
			: editors;

	/** Selects `range` in the data editor, opening it beside the pane `from` sits in if it's hidden. */
	async function selectInEditor(range: TextRange, from: Element) {
		panes = withJumpTarget(panes, 'editor', slotOf(from), !wide);
		const pane = dataEditors();
		pane.tab = 'data';
		await tick();
		pane.of.data?.select(range.start, range.end);
	}

	/**
	 * Jumps to the value at `path` in the data editor, as selectInEditor shows it, where the text has it,
	 * found as `format` lays the text out.
	 */
	function selectPathInEditor(
		path: Path,
		from: Element,
		format: TextFormat = parsed.format
	) {
		if (madeFromFiles) return;
		const range = locate(text, path, format);
		if (!range) return;
		jumped(path, from);
		inBackground(selectInEditor(range, from));
	}

	let outlinePane = $state<HTMLElement>();
	/**
	 * Brings a markdown heading picked in the outline pane into view in the preview where one
	 * shows, else selected in the editor.
	 */
	function goToHeading(path: Path, from: Element | undefined) {
		if (shownPanes.includes('preview') || !from) {
			if (from) jumped(path, from);
			revealPath(path);
		} else selectPathInEditor(path, from);
	}

	/** Holds the value last jumped to, with the document it is in: the address names it while that shows. */
	let at = $state.raw<{ path: Path; name: string | undefined } | undefined>(
		address.at && { path: address.at, name: undefined }
	);
	/** Holds the value a link named (`at`), until its document shows: then the panes bring it into view. */
	let linkedAt = address.at;
	$effect(() => {
		if (!linkedAt || !parsed.hasValue) return;
		const path = linkedAt;
		linkedAt = undefined;
		untrack(() => {
			at = { path, name: shown.shownName };
			revealAt(path);
		});
	});

	/**
	 * Makes a jump to `path` from the pane `from` sits in a step Back returns from: the history entry
	 * you are in keeps where you are now, and the address names the value.
	 */
	function jumped(path: Path, from: Element, opening?: Promise<unknown>) {
		const slot = slotOf(from);
		jumps.jump(viewNow(), slot === undefined ? 'other' : panes[slot], opening);
		at = { path, name: shown.shownName };
	}

	/** Finds the preview's scrolling box, where one shows. */
	const previewScroller = () =>
		[...document.querySelectorAll<HTMLElement>('.preview-scroll')].find((el) =>
			el.checkVisibility()
		);

	/** Tells where you are in the panes: their layout, the preview's scroll, the data editor's selection. */
	const viewNow = (): ViewState => ({
		// A plain copy: a history entry holds only what the browser can clone.
		panes: [panes[0], panes[1]],
		preview: previewScroller()?.scrollTop,
		editor: dataEditors().of.data?.place(),
		comparison: keepComparison()
	});

	/** Holds files compared that a jump left, by the number a history entry names them by (ViewState.comparison). */
	// Not state: only Back reads it, nothing draws from it.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const keptComparisons = new Map<number, KeptComparison>();
	interface KeptComparison {
		/** Holds the comparison as it showed, to tell whether it still does. */
		comparison: Compared;
		files: NonNullable<typeof lastFilesShown>;
		compared: Current[];
		rulesName: string | undefined;
		auiText: string;
		arrivedOptions: string | undefined;
		/** Holds the view choices not saved yet: they show again over the options. */
		edits: AuiEdit[];
	}
	/**
	 * Keeps the files compared that show, with their rules file, options and unsaved view choices, for
	 * Back to show again: in memory, as files dropped can't go into a history entry. None where no
	 * comparison shows.
	 */
	function keepComparison(): number | undefined {
		const comparison = shown.comparison;
		if (!comparison || !lastFilesShown) return undefined;
		const id = keptComparisons.size + 1;
		keptComparisons.set(id, {
			comparison,
			files: lastFilesShown,
			compared: shown.compared,
			rulesName: shown.rulesName,
			auiText,
			arrivedOptions,
			edits: viewEdits.edits
		});
		return id;
	}

	/** Shows files compared that a jump left again, as they were: rules file, options and unsaved view choices. */
	function reopenComparison(k: KeptComparison) {
		const { read, unreadable, folder, folderAui } = k.files;
		showFiles(read, unreadable, folder, folderAui);
		shown.compared = k.compared;
		shown.rulesName = k.rulesName;
		auiText = k.auiText;
		arrivedOptions = k.arrivedOptions;
		applyOptions(auiText);
		carriedEdits = k.edits;
	}

	/** Puts the preview's scroll and the data editor's selection back where `viewNow` found them. */
	function restoreView(view: ViewState) {
		const scroller = previewScroller();
		if (scroller && view.preview !== undefined)
			scroller.scrollTop = view.preview;
		if (view.editor) dataEditors().of.data?.restore(view.editor);
	}

	/** Brings the value at `path` into view in every pane that shows the document, opening none. */
	function revealAt(path: Path) {
		revealPath(path);
		const range = dataShown && locate(text, path, parsed.format);
		if (range) dataEditors().of.data?.select(range.start, range.end);
	}

	/** Holds what the preview should bring into view: the value at the editor's cursor, or the match found. */
	let reveal = $state<Reveal>();
	/** Brings `path` into view in the preview, again if it is already the one shown. */
	const revealPath = (path: Path, occurrence?: number) => {
		reveal = { path, occurrence, seq: untrack(() => reveal?.seq ?? 0) + 1 };
		pointStructureAt(path);
	};
	/**
	 * Holds what the structure pane should point at: what the preview is told to bring into view, and a
	 * value Alt+clicked in the preview or outline, which the preview itself leaves where it is.
	 */
	let structureReveal = $state<Reveal>();
	const pointStructureAt = (path: Path) =>
		(structureReveal = {
			path,
			seq: untrack(() => structureReveal?.seq ?? 0) + 1
		});
	/**
	 * Runs one find over the document for every pane that shows it: the preview, the outline and the
	 * structure mark its matches and follow the one gone to. The editor keeps its own Ctrl+F.
	 */
	const find = new DocumentFind();
	/** Holds the part of the document the preview shows (the select option), for the document it is in. */
	let findScope = $state.raw<{ of: unknown; scope: FindScope | undefined }>();
	$effect(() => {
		const v = parsed.value;
		// The find covers what the preview shows: a match outside the selected part couldn't be shown.
		const scope = findScope && findScope.of === v ? findScope.scope : undefined;
		untrack(() => find.setDocument(v, undefined, scope));
	});
	$effect(() => {
		const c = find.current;
		if (c) untrack(() => revealPath(c.path, c.occurrence));
	});
	/** Says the Files pane shows: the folder being browsed. */
	const filesShown = $derived(arranged.includes('files'));
	/** Says a pane shows the document: the editor, the preview, the outline or the structure. */
	const documentShown = $derived(
		arranged.some((p) => p !== 'none' && p !== 'files')
	);
	/**
	 * Remembers whether the reader is at Files rather than the document: the pane last clicked or gone
	 * into, else what opened last there (a folder, or a document). The status bar's find and the top
	 * bar's path follow it.
	 */
	let inFiles = $state(true);
	/** Says the reader is at Files: in use last, or the only pane showing something. */
	const atFiles = $derived(
		filesShown && (inFiles || !documentShown || !parsed.hasValue)
	);
	/** Says a pane shows an open document: the top bar names it, and Files carries its own path. */
	const documentOpen = $derived(documentShown && parsed.hasValue);
	/**
	 * Picks the path in the top bar: the settings page's while it shows; the open document's while a
	 * pane shows one (empty for one from no folder: its name then); else where Files is. A click in
	 * Files leaves it as it is: Files has its own path while the document shows.
	 */
	const headerTrail = $derived(
		folders.settingsOpen || !documentOpen ? folders.trail : folders.docTrail
	);
	/** Runs the find over the folder in the Files pane: its rows. */
	const filesFind = new DocumentFind();
	$effect(() => {
		const rows = folders.listing?.rows;
		untrack(() => filesFind.setDocument(rows));
	});
	/** Holds what the Files pane should bring into view: the match found. */
	let filesReveal = $state<Reveal>();
	$effect(() => {
		const c = filesFind.current;
		if (c)
			untrack(
				() =>
					(filesReveal = {
						path: c.path,
						occurrence: c.occurrence,
						seq: (filesReveal?.seq ?? 0) + 1
					})
			);
	});
	/** Holds the find the status bar's box drives: the folder's while the reader is at Files, else the document's. */
	const finding = $derived(atFiles ? filesFind : find);
	// What was typed goes along to the other document; the one left stops searching and marking.
	let lastFinding = untrack(() => finding);
	$effect(() => {
		const now = finding;
		untrack(() => {
			if (now === lastFinding) return;
			now.regex = lastFinding.regex;
			now.query = lastFinding.query;
			lastFinding.query = '';
			lastFinding = now;
		});
	});
	/** Names what the status bar's find searches, for its box: the folder in Files, or the document. */
	const findingName = $derived(
		finding === filesFind
			? folders.trail.at(-1)?.name
			: (folders.docTrail.at(-1)?.name ?? shown.shownName)
	);
	/** Notes which pane a click or the keyboard went into, for the status bar's find. */
	function notePane(e: Event) {
		inFiles = !!(e.target as Element).closest('.files-pane');
		const slot = (e.target as Element).closest(
			'.main > .slot-1, .main > .slot-3'
		);
		if (slot) workedIn = slot.classList.contains('slot-1') ? 0 : 1;
	}
	/** A pane shows the data or a folder, not only an editor: the status bar's find has something to find in. */
	const findable = $derived(
		shownPanes.some(
			(p) =>
				p === 'files' || p === 'preview' || p === 'outline' || p === 'structure'
		)
	);
	/** Holds the status bar's find box, for Ctrl+F to go to. */
	let findInput = $state<HTMLInputElement>();
	/** Holds where the data editor's cursor rests, as a path into the data, for the header. */
	let cursorPath = $state<Path>();
	/** Holds whether the options reference beside the aui file's editor is shown, as the reader last left it. */
	let optionReference = $state(load(STORE.optionReference) === 'on');
	$effect(() => {
		if (optionReference) save(STORE.optionReference, 'on');
		else remove(STORE.optionReference);
	});
	$effect(() => {
		void shown.shownName;
		cursorPath = undefined;
	});
	/** Jumps from the data editor `from` to the value at `offset`, in the preview beside it. */
	function showInPreview(offset: number, from: Element) {
		const path = pathAt(text, offset, parsed.format);
		jumped(path, from);
		// The outline follows the cursor as well as the preview does.
		if (!panes.includes('outline'))
			panes = withJumpTarget(panes, 'preview', slotOf(from), !wide);
		revealPath(path);
	}

	/**
	 * Parses `src` with its own options when it arrived with them, so it is drawn once and never with
	 * the last document's: a big table under the home page's `tiles` view built every row as a tile.
	 */
	function parseWithOwnOptions(src: string) {
		if (
			src === arrived
			&& arrivedOptions !== undefined
			&& arrivedOptions === auiText
		)
			applyOptions(arrivedOptions);
		parse(src);
	}
	parse(untrack(() => text));
	debounced(
		() => text,
		// Parsing 10 MB takes ~15 ms, so large documents wait longer for typing to pause.
		// Text that arrived whole, from an example or a file, isn't being typed: no wait.
		(src) =>
			src === untrack(() => arrived)
				? 0
				: 150 + Math.min(1000, src.length / 20_000),
		(src) => {
			parseWithOwnOptions(src);
			if (shown.loadedText !== undefined && src !== shown.loadedText)
				shown.exampleId = '';
			// Not kept (too big, storage full, or about files the next visit won't have): the older
			// text mustn't come back on the next visit.
			if (
				src === shown.aboutOpened
				|| src.length > MAX_SAVED_CHARS
				|| !trySave(STORE.text, src)
			)
				remove(STORE.text);
		}
	);

	// What the text reads as depends on its file's name too (`.md` is markdown). The last visit's
	// file comes back after its saved text was read, under no name, and with the same text, which
	// the parse above never reads again: a new name reads it again.
	let parsedName = untrack(() => shown.dataName);
	$effect(() => {
		const name = shown.dataName;
		if (name === parsedName) return;
		parsedName = name;
		untrack(() => parseWithOwnOptions(text));
	});

	/** Holds what the reader changed in the preview's tables against the options: Save view writes it. */
	const viewEdits = new ViewEdits();
	/**
	 * Holds view choices not saved yet that came back with a comparison (reopenComparison): the
	 * preview shows them over the options, and Save view writes them with the new ones.
	 */
	let carriedEdits = $state.raw<AuiEdit[]>([]);
	// Discard drops them too; anything else opening does.
	let discards = 0;
	$effect(() => {
		const run = viewEdits.run;
		if (run === discards) return;
		discards = run;
		carriedEdits = [];
	});
	/** Holds the options the preview shows: the file's, with the carried view choices over them. */
	const previewOptions = $derived.by(() =>
		carriedEdits.length
			? withAuiEdits(settings.auiOptions, carriedEdits)
			: settings.auiOptions
	);

	// Options and CSS are small and edited in short bursts; a short debounce keeps typing smooth.
	let auiRead = $state.raw(readAui(untrack(() => auiText)));
	/** Remembers the options text `options` was read from: the same text again is read once. */
	let auiFrom = untrack(() => auiText);
	/** Applies options text to the preview; half-typed JSON keeps the last that parsed. */
	function applyOptions(src: string) {
		if (src === auiFrom) return;
		auiFrom = src;
		const next = readAui(src);
		auiRead = next.invalid
			? { ...next, file: untrack(() => auiRead.file) }
			: next;
	}
	let appliedCss = $state(untrack(() => css));
	debounced(
		() => auiText,
		200,
		(src) => {
			applyOptions(src);
			save(STORE.auiText, src);
			// Beside an open file only once they parse: half-typed JSON there would break its reader.
			if (!auiRead.invalid) inBackground(onDisk.saveBeside('aui', src));
			// Into the comparison's rules file, once there is one and the text changed since it arrived.
			if (!auiRead.invalid && src !== untrack(() => arrivedOptions))
				inBackground(saveComparisonRules(src, false));
			const id = untrack(() => shown.exampleId);
			const own = untrack(() => exampleOptions);
			if (id && own !== undefined) {
				if (sameAui(src, own)) remove(exampleOptionsKey(id));
				else save(exampleOptionsKey(id), src);
			}
		}
	);
	debounced(
		() => css,
		200,
		(src) => {
			appliedCss = src;
			save(STORE.css, src);
			inBackground(onDisk.saveBeside('css', src));
		}
	);
	// Beside an open file only once it parses, as the options: half-typed JSON there would break its reader.
	debounced(
		() => schemaText,
		200,
		(src) => {
			if (untrack(() => schemaParses))
				inBackground(onDisk.saveBeside('schema', src));
		}
	);

	// An example keeps what the reader changes in its tables at once: there's no file to write, and
	// its own options are a click away (ExampleChangedBar). A file waits for Save view, unless the
	// reader chose to save at once. (A folder's table in Files keeps its own, per folder: FilesPane.)
	/** Tells whether files picked together are compared: Save view writes into their rules file. */
	const comparing = $derived(shown.compared.length > 1);
	/** Holds the aui file read with the files compared that keeps their rules, and how many it holds. */
	const rulesFrom = $derived.by(() => {
		if (!comparing) return undefined;
		const name = comparisonAuiName(shown.opened.map((f) => f.name));
		const file = shown.opened.find((f) => f.name === name);
		const count = file ? countCompareRules(file.decoded.text) : 0;
		return file && count ? { name: file.name, count } : undefined;
	});
	/** Names the aui file that keeps the comparison's rules, none until one is picked. */
	const comparisonRulesName = $derived(
		comparing
			? (shown.rulesName ?? ws.rulesFor(shown.compared)?.name)
			: undefined
	);

	/**
	 * Writes the comparison's rules, its `compare` options, into its rules file: one file keeps the rules
	 * of many comparisons. `ask`, from a click: asks where when there is none yet.
	 */
	async function saveComparisonRules(src: string, ask: boolean) {
		const at = untrack(() => shown.compared);
		if (at.length < 2) return;
		const r = await ws.saveComparisonRules(at, src, ask);
		if (r && 'written' in r) shown.rulesName = r.written;
		else if (r)
			toast(
				t('app.rulesFileOwned', { name: r.ownAui, data: r.of }),
				undefined,
				{ tone: 'warn' }
			);
	}

	/**
	 * Keeps what the reader changed in the view in the aui file's text, which its debounce writes
	 * beside the file. The reader's Save in a comparison also writes its rules file, asking which
	 * when there is none yet.
	 */
	const saveView = $derived<SaveView>({
		file: comparing ? comparisonRulesName : shown.auiName,
		invalid: auiRead.invalid,
		atOnce: !!shown.exampleId || display.savesView,
		save: (edits, how) => {
			auiText = editAui(
				untrack(() => auiText),
				edits
			);
			// In the options now: the preview needn't lay them over any more.
			carriedEdits = [];
			if (how?.always) display.savesView = true;
			else if (!how?.atOnce && comparing)
				inBackground(saveComparisonRules(auiText, true));
		}
	});
	const exampleChanged = $derived(
		!!shown.exampleId
			&& exampleOptions !== undefined
			&& !sameAui(auiText, exampleOptions)
	);
	function resetExample() {
		if (exampleOptions === undefined) return;
		auiText = exampleOptions;
		remove(exampleOptionsKey(shown.exampleId));
		viewEdits.discard();
	}

	// Offers each opened folder's own themes beside the built-in ones.
	$effect(() => {
		display.ownThemes = ws.opened
			.map((o) => ({
				label: o.entry.name,
				themes: ws.themes.filter((t) =>
					t.id.startsWith(`folder:${o.entry.id}:`)
				)
			}))
			.filter((g) => g.themes.length);
	});
	// The address names the example, the file in a remembered folder or the folder shown (text
	// pasted or files opened once have none), and the layout.
	const jumps = syncAddress({
		ready: () => !restoring,
		shown: () => {
			const e = allExamples.find((x) => x.id === shown.exampleId);
			// What shows: the document while a pane shows it, Files' folder while Files shows (or what
			// its files make together is the document).
			return {
				settings: folders.settingsOpen,
				example:
					!documentShown || linkWait.waiting || !e ? undefined : exampleLink(e),
				inFolder: documentShown
					? (linkWait.waiting?.link ?? shownInFolder)
					: undefined,
				place: filesShown || folders.togetherOn ? folders.place : undefined,
				panes,
				stacked,
				at:
					documentShown && at && at.name === shown.shownName
						? at.path
						: undefined
			};
		},
		show: showAddress
	});
	$effect(() => save(STORE.example, shown.exampleId));
	$effect(() => save(STORE.tab, editors.tab));
	$effect(() => save(STORE.tab2, editors2.tab));
	/** A shown editor pane has the data open. */
	const dataShown = $derived(
		(shownPanes.includes('editor') && tabOf(editors) === 'data')
			|| (shownPanes[0] === 'editor'
				&& shownPanes[1] === 'editor'
				&& tabOf(editors2) === 'data')
	);

	const colorScheme = $derived(display.colorScheme);
	const dark = $derived(display.dark);
	const fonts = $derived(display.fonts);
	const webMedia = display.webMedia;
	const format = $derived(display.format);
	/** Holds the reader's language: the picked locale, else the browser's. */
	const language = $derived(display.language);
	/**
	 * Combines the aui file with its folders' and parts', in the reader's language; beneath them what the
	 * file states, a YAML file's comments as descriptions, and the schema's.
	 */
	const fromSidecars = $derived(
		documentOptions({
			aui: auiRead.file,
			folders: auiAround.folderAui,
			parts: auiAround.parts,
			schema: schemaText,
			schemaFiles: schemaRefFiles,
			language,
			names: { data: shown.currentName ?? 'data.json', schema: schemaPath },
			comments: parsed.comments,
			fileOptions: shown.documentOptions
		})
	);
	/** Lists what the files beside the data say wrong; the aui file's own errors show apart. */
	const sidecarProblems = $derived([
		...shown.comparedProblems,
		...fromSidecars.problems
	]);
	const shownOptions = $derived(fromSidecars.auiOptions);
	const underOptions = $derived(fromSidecars.schemaOptions);
	/** Holds how the preview shows the document, and so how an export of it shows it too. */
	const settings: ViewerSettings = $derived({
		auiOptions: shownOptions,
		schemaOptions: underOptions,
		schema: schemaText || undefined,
		schemaFiles: schemaRefFiles,
		format,
		paging: display.paging,
		theme: display.themeCss,
		css: appliedCss,
		language,
		colorScheme: colorScheme === 'system' ? undefined : colorScheme,
		fonts,
		licensee: license.licensee
	});
	/** Holds where the preview's last schema check found the data breaks its schema. */
	let schemaErrors = $state.raw<SchemaErrors>();
	/** Marks in the data's text what the page found wrong there: keys written twice, CSV rows, schema errors. */
	const dataMarks = $derived(
		parsed.readFrom === undefined
			? undefined
			: {
					text: parsed.readFrom,
					list: problemMarks(
						parsed.readFrom,
						parsed.format,
						{
							duplicates: parsed.duplicates,
							csvProblems: parsed.csvProblems,
							schema: schemaErrors
						},
						format.locale
					)
				}
	);
	/** Says what the value at an offset of the data's text reads as, while the text is the one read. */
	const explainData = (offset: number) =>
		parsed.readFrom === text
			? explainAt(
					text,
					parsed.format,
					parsed.value,
					{ under: underOptions, over: shownOptions },
					format,
					offset
				)
			: null;
	/** Offers the data's keys and values in the aui file's tab, its field names in the CSS tab. */
	const dataShape = shapeOf(() => (parsed.hasValue ? parsed.value : undefined));
	const suggestKeys = keySuggester(dataShape);
	const suggestCss = cssSuggester(() => fieldNamesOf(parsed.value));

	/** Holds the data's file name, for what only a name says (markdown) and for naming a copy. */
	const exportName = $derived(
		shown.dataName ?? `${shown.docName}.${parsed.format}`
	);
	/**
	 * Holds the options an export goes by: the file's with what the reader changed in the view and hasn't
	 * saved, so it shows what the preview shows, and a mask picked there masks the export too. Only the
	 * export's: the preview's own options stay the file's, against which it works out those changes.
	 */
	const exportOptions = $derived(
		viewEdits.edits.length
			? withAuiEdits(shownOptions, viewEdits.edits)
			: shownOptions
	);
	/** Exports what shows, as it is when an export starts. */
	const exporting = new Exporting(
		ws,
		() => ({
			work: {
				name: exportName,
				// A file opened from its bytes shows no text: its JSON is written when an export asks.
				get text() {
					return text === '' && shown.fromBytes && shown.opened.length === 1
						? shown.opened[0].decoded.text
						: text;
				},
				value: parsed.value,
				auiOptions: exportOptions,
				auiText,
				css,
				schema: schemaText,
				schemaFiles: schemaRefFiles,
				folderAui: auiAround.folderAui
			},
			title: pageTitle(exportOptions, shown.docName),
			printedName: shown.printedName,
			settings: { ...settings, auiOptions: exportOptions },
			format: parsed.format,
			error: parsed.error,
			underOptions,
			comparison: shown.comparison
		}),
		(schema) => {
			schemaText = schema;
			schemaPath = undefined;
			schemaRefFiles = {};
		}
	);
	// Before rendering, so the page doesn't draw once in the old language.
	$effect.pre(() => useLanguage(language, ws.catalogs));
	// What the page says it is in: the catalog actually read, not a tag that fell back to English.
	$effect.pre(() => {
		document.documentElement.lang = resolvedLanguage(language, ws.catalogs);
	});
	// A short sample ties between Chinese encodings; the reader's data locale breaks the tie.
	$effect(() => {
		ws.textLocale = format.locale ?? language;
	});

	/** Sets the share of the main area below which no pane gets narrower or shorter. */
	const MIN_SPLIT = 15;
	/** Holds the editor's share of the width, in %, when side by side. */
	let split = $state(Number(load(STORE.split)) || DEFAULT_SPLIT);
	/** Holds the first pane's share of the height, in %, when one is above the other. */
	let rows = $state(initial.rows);
	/** A splitter is being dragged: no text gets selected meanwhile. */
	let dragging = $state(false);
	let mainEl: HTMLElement;
	const round = (n: number) => String(Math.round(n * 10) / 10);
	$effect(() => save(STORE.split, round(split)));
	keepLayout(
		() => ({
			panes: panes.join(','),
			stacked: String(stackedChoice),
			rows: round(rows)
		}),
		initial.fromLink
	);
	/** Gives where the pointer is in the main area, in % of its width or height. */
	const share = (e: PointerEvent, across: boolean) => {
		const r = mainEl.getBoundingClientRect();
		return across
			? ((e.clientY - r.top) / r.height) * 100
			: ((e.clientX - r.left) / r.width) * 100;
	};

	const TABS: { id: Tab; label: PlainKey }[] = [
		{ id: 'data', label: 'app.tabData' },
		{ id: 'aui', label: 'common.aui' },
		{ id: 'css', label: 'app.tabCss' },
		{ id: 'schema', label: 'app.tabSchema' }
	];
	/** Tells whether the Schema tab's text reads as JSON: only then is it written beside the data. */
	const schemaParses = $derived.by(() => {
		if (!schemaText.trim()) return true;
		try {
			JSON.parse(schemaText);
			return true;
		} catch {
			return false;
		}
	});
	/** Names the tab's file beside the data. */
	const sidecarOf = (tab: Exclude<Tab, 'data'>): Sidecar => tab;
	/** Counts how many options apply; nothing when there are none. */
	function optionCount(of: object | undefined) {
		const n = of ? Object.keys(of).length : 0;
		return n ? String(n) : undefined;
	}
	const tabBadge = $derived<Record<Tab, string | undefined>>({
		data: parsed.error ? '!' : undefined,
		aui: auiRead.errors.length ? '!' : optionCount(auiRead.file),
		css: appliedCss.trim() ? '•' : undefined,
		schema: schemaBadge()
	});
	/** Marks the Schema tab: `!` where its text isn't JSON, `•` where it holds a schema. */
	function schemaBadge() {
		if (!schemaParses) return '!';
		return schemaText.trim() ? '•' : undefined;
	}
</script>

<svelte:head><title>{onDisk.dirty ? '• ' : ''}Arbitrary UI</title></svelte:head>

{#snippet editorPane(pane: Editors, cls: string)}
	<section
		class="pane screen-only {cls}"
		aria-label={t('app.editors')}
		data-slot={SLOT.indexOf(cls) < 0 ? undefined : SLOT.indexOf(cls)}
	>
		<EditorTabs
			tabs={TABS.filter((tb) => !(madeFromFiles && tb.id === 'data')).map(
				(tb) => ({
					id: tb.id,
					label: tb.id === 'aui' ? shown.auiName : t(tb.label),
					...(tb.id === 'aui' && { title: t('app.auiTabTitle') }),
					badge: tabBadge[tb.id]
				})
			)}
			bind:value={() => tabOf(pane), (v) => (pane.tab = v)}
		>
			{#snippet actions()}
				{@const tab = tabOf(pane)}
				{#if ws.current && tab !== 'data' && onDisk.needsPick[sidecarOf(tab)]}
					<button
						class="file-action small-label"
						use:tooltip={shownInFolder
							? t('app.saveInFolderTitle', { kind: tab })
							: t('app.saveBesideTitle', { kind: tab })}
						onclick={startInBackground(async () => {
							const side = tab;
							const kind = sidecarOf(side);
							const src = {
								aui: auiText,
								css,
								schema: schemaText
							}[side];
							await onDisk.pickBeside(kind, src);
						})}
					>
						{t('app.saveBeside')}
					</button>
				{/if}
				{#if ws.current}
					<button
						class="file-action small-label"
						disabled={!onDisk.dirty}
						use:tooltip={onDisk.dirty
							? t('app.saveTitle')
							: t('app.savedTitle')}
						onclick={startInBackground(() => onDisk.save())}
					>
						{onDisk.dirty ? t('app.save') : t('app.saved')}
					</button>
				{/if}
				{#if tab === 'aui'}
					<button
						class="icon-button reference"
						aria-pressed={optionReference}
						use:tooltip={t('app.optionReferenceTitle')}
						onclick={() => (optionReference = !optionReference)}
					>
						{t('app.optionReference')}
					</button>
				{/if}
				<!-- Empty, the tab offers the same in its own middle. -->
				{#if tab === 'schema' && schemaText.trim()}
					<button
						class="file-action small-label"
						disabled={!exporting.canSchema}
						onclick={() => exporting.makeSchemaInTab()}
					>
						{t('app.makeSchema')}
					</button>
				{/if}
				<!-- The editor formats JSON only. -->
				{#if tab !== 'css' && !(tab === 'data' && (parsed.format !== 'json' || codeFile))}
					<button
						onclick={() => pane.of[tab]?.format()}
						class="icon-button format"
						use:tooltip={t('app.formatTitle')}
					>
						{t('app.format')}
					</button>
				{/if}
			{/snippet}
			{#snippet panel(id)}
				{#if id === 'data'}
					<CodeEditor
						bind:this={pane.of.data}
						share="data"
						bind:value={text}
						{dark}
						measureKey="{display.theme} {fonts}"
						language={dataLanguage}
						marks={dataMarks}
						explain={explainData}
						onreveal={showInPreview}
						oncursor={(offset) =>
							(cursorPath = pathAt(text, offset, parsed.format))}
					/>
				{:else if id === 'aui'}
					<AuiPane
						bind:text={auiText}
						bind:editor={pane.of.aui}
						suggest={suggestKeys}
						starters={() => auiStarters(dataShape())}
						bind:dragging
						{dark}
						measureKey="{display.theme} {fonts}"
						reference={optionReference}
						format={settings.format}
						theme={settings.theme}
					/>
				{:else if id === 'css'}
					<CodeEditor
						bind:this={pane.of.css}
						share="css"
						bind:value={css}
						{dark}
						measureKey="{display.theme} {fonts}"
						language="css"
						suggest={suggestCss}
					/>
					{#if !css.trim()}
						<EditorIntro
							title={t('app.cssIntroTitle')}
							about={t('app.cssIntro')}
							starters={cssStarters(dataShape())}
							onpick={(picked) => {
								css = picked;
								pane.of.css?.select(picked.length, picked.length);
							}}
						/>
					{/if}
				{:else if id === 'schema'}
					<div class="schema">
						<CodeEditor
							bind:this={pane.of.schema}
							share="schema"
							bind:value={schemaText}
							{dark}
							measureKey="{display.theme} {fonts}"
							language="json"
						/>
						{#if !schemaText.trim()}
							<div class="schema-empty">
								<p>{t('app.schemaEmpty')}</p>
								<button
									class="tool-button"
									disabled={!exporting.canSchema}
									onclick={() => exporting.makeSchemaInTab()}
								>
									{t('app.makeSchema')}
								</button>
							</div>
						{/if}
					</div>
				{/if}
			{/snippet}
		</EditorTabs>
	</section>
{/snippet}

{#snippet previewPane(first: boolean, cls: string)}
	<section
		class="pane {cls}"
		aria-label={t('app.preview')}
		data-slot={first ? shownPanes.indexOf('preview') : 1}
	>
		{#if first}
			{#if restoring}
				<RestoringBanner
					folder={Object.values(ws.listing)[0]}
					locale={format.locale}
					onskip={restoreSkippable ? () => (restoring = false) : undefined}
				/>
			{/if}
			<!-- While the last visit's file comes back, the text may be read before its name is known. -->
			<DocumentBars
				read={parsed.read}
				locale={format.locale}
				hideError={restoring}
				onrevealrow={(path, from) => selectPathInEditor(path, from, 'csv')}
				part={shown.partOf?.part}
				onreadall={() => inBackground(readWhole())}
				edits={viewEdits}
				{saveView}
			>
				{#snippet notices()}
					{#if linkWait.waiting}
						<LinkedFileBar
							link={linkWait.waiting.link}
							problem={linkWait.waiting.problem}
							onaction={startInBackground(() => linkWait.retry())}
							ondismiss={() => (linkWait.waiting = undefined)}
						/>
					{/if}
					{#if ws.current}
						<DiskNotices
							{onDisk}
							name={shown.printedName}
						/>
					{/if}
					{#if shown.guessed.length}
						<EncodingNotice
							files={shown.guessed}
							saving={!!ws.current}
							onpick={pickEncoding}
						/>
					{/if}
					{#if onDisk.savedAsUtf8 && ws.current}
						<Banner tone="warn">
							{t('encoding.savedAsUtf8', {
								...onDisk.savedAsUtf8,
								code: `U+${onDisk.savedAsUtf8.char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`
							})}
							{#snippet actions()}
								<button onclick={() => (onDisk.savedAsUtf8 = undefined)}>
									{t('app.dismiss')}
								</button>
							{/snippet}
						</Banner>
					{/if}
					{#if shown.skippedFiles.length}
						<SkippedFiles
							files={shown.skippedFiles}
							ondismiss={() => (shown.skippedFiles = [])}
						/>
					{/if}
					{#if exporting.schemaMade && exporting.schemaMade.of === exportName}
						<SchemaMadeBar
							made={exporting.schemaMade}
							locale={format.locale}
							onreveal={selectPathInEditor}
							ondismiss={() => (exporting.schemaMade = undefined)}
						/>
					{/if}
					{#if exampleChanged}
						<ExampleChangedBar onreset={resetExample} />
					{/if}
					<SidecarProblems
						file={shown.auiName}
						auiErrors={auiRead.errors}
						problems={sidecarProblems}
					/>
				{/snippet}
			</DocumentBars>
		{/if}
		<!-- A size container, so a table can fill the pane's height (cqh) and scroll inside it. -->
		<DocumentBody
			read={parsed.read}
			{text}
			edits={viewEdits}
			onaltclick={madeFromFiles
				? undefined
				: (hit, from, target) => inBackground(showHit(hit, from, target))}
			class="preview-scroll"
		>
			{#snippet head()}
				{#if first}
					<PrintedName name={shown.printedName} />
				{/if}
			{/snippet}
			<!-- Out into the pane's padding, so a theme's background fills the pane;
			     the content stays where the padding puts it. -->
			<Preview
				value={parsed.value}
				maximizable={false}
				onviewedits={(e) =>
					viewEdits.take(carriedEdits.length ? [...carriedEdits, ...e] : e)}
				onschemaerrors={(e) => (schemaErrors = e)}
				onscope={(scope) => (findScope = { of: parsed.value, scope })}
				duplicates={parsed.duplicates}
				openLink={(href) => followLink(ws, href, openLinked)}
				atHeading={shown.linkedHeading}
				auiOptions={previewOptions}
				{rulesFrom}
				format={settings.format}
				paging={settings.paging}
				theme={settings.theme}
				css={settings.css}
				{reveal}
				schemaOptions={settings.schemaOptions}
				schema={settings.schema}
				schemaFiles={settings.schemaFiles}
				source={parsed.source}
				text={parsed.text}
				markPaths
				log={parsed.format === 'log'}
				ownSearch={false}
				{find}
				{webMedia}
				localFile={async (path) =>
					shown.opened.find((f) => f.name === path)?.file
					?? (await ws.fileBeside(path))
					?? (await exampleFile(shown.besideExample, path))}
				class="preview-fill"
			/>
			{#snippet empty()}
				<p class="empty">
					{t('app.empty')}
				</p>
			{/snippet}
		</DocumentBody>
	</section>
{/snippet}

<svelte:window
	onkeydown={(e) => {
		// Alt+R: the splitter, whose arrows size the panes or dock one at a side. By the key's place,
		// so it holds on every keyboard layout.
		const held = heldModifier(e);
		if (held === 'alt' && e.code === 'KeyR' && focusSplitter()) {
			e.preventDefault();
			return;
		}
		// Esc shows the rest again, once nothing it would close first is open: a menu, a field being
		// typed in, a table or code block over the window.
		if (
			e.key === 'Escape'
			&& held === 'none'
			&& filled !== undefined
			&& !e.defaultPrevented
			&& !typingIn(e.target)
			&& !document.querySelector('.au-maximized')
		) {
			e.preventDefault();
			filled = undefined;
			return;
		}
		if (held !== 'mod') return;
		const key = e.key.toLowerCase();
		// Ctrl+S saves the file open; text no file holds (pasted, an example) as a new one. Never the
		// browser's own Save, which would save the app's page.
		if (key === 's') {
			e.preventDefault();
			if (ws.current) inBackground(onDisk.save());
			else if (text.trim() && !shown.comparison) inBackground(saveAsNew());
		}
		// Ctrl+F: the status bar's find, but in the editor (its own find, over the file's text) and in
		// the status bar's box itself (the browser's find, for the words around the values).
		if (key === 'f' && findable && findInput) {
			const focused = document.activeElement;
			if (focused === findInput || focused?.closest('.cm-editor')) return;
			e.preventDefault();
			findInput.focus();
			findInput.select();
		}
	}}
	onfocus={startInBackground(() => onDisk.recheck())}
/>

<!-- Dropping JSON files anywhere opens them; several at once are combined for comparison. -->
<div
	class="app"
	role="presentation"
	ondragover={(e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dropping = true;
	}}
	ondragleave={(e) => {
		if (!e.relatedTarget) dropping = false;
	}}
	ondrop={(e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dropping = false;
		if (e.dataTransfer)
			inBackground(openDropped(takeDrop(e.dataTransfer, supported())));
	}}
>
	{#if dropping}
		<div class="drop-target">
			{t('app.dropFiles')}
		</div>
	{/if}
	<FreezeReport />
	<LicenseNotice {license} />
	{#if changesSince}
		<ChangelogDialog
			entries={changelog.entries}
			since={changesSince.since}
			onclose={() => (changesSince = undefined)}
		/>
	{/if}
	<header
		class="header screen-only"
		hidden={filled !== undefined}
	>
		<h1 class="title">
			<!-- The app's home page: the examples and everything opened, as big icons. -->
			<a
				id="home"
				href={resolve('/app')}
				class="home"
				onclick={(e) => {
					if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
					e.preventDefault();
					folders.showHome();
				}}
			>
				<Logo class="logo" /><span class="home-name">Arbitrary UI</span>
			</a>
		</h1>
		<HeaderName
			id="trail"
			{folders}
			trail={headerTrail}
			name={shown.shownName}
			path={ws.current?.path}
		/>
		{#if dataShown && cursorPath?.length}
			<CursorPlace
				path={cursorPath}
				value={parsed.value}
				locale={format.locale}
			/>
		{/if}

		<!-- No accept list: iOS grays out every file whose extension it has no type for (.jsonl,
			.ndjson, .lrc), with no way past it. Dropped files aren't filtered either. -->
		<input
			bind:this={fileInput}
			type="file"
			multiple
			id="file-input"
			class="file-input"
			onchange={(e) => {
				const input = e.currentTarget;
				if (input.files) inBackground(openFiles(input.files), input);
				input.value = '';
			}}
		/>
		<div class="tools">
			<!-- Opens the settings page, as the home page's Settings tile does. -->
			<button
				class="form-control header-button settings-button"
				aria-pressed={folders.settingsOpen}
				aria-label={t('settings.title')}
				use:tooltip={t('app.displaySettingsTitle')}
				onclick={() =>
					folders.settingsOpen ? folders.showHome() : folders.showSettings()}
			>
				<IconSlidersHorizontal
					class="icon"
					aria-hidden="true"
				/>
			</button>
			<ExportMenu
				can={{ fields: exporting.canFields, schema: exporting.canSchema }}
				disabled={!parsed.hasValue || exporting.busy}
				onexport={(as) => exporting.run(as)}
			/>
			<!-- A document made from files shows only as a preview: no panes to arrange. -->
			<LayoutMenu
				bind:panes
				bind:stackedChoice
				{stacked}
				hidden={madeFromFiles}
			/>
		</div>
	</header>

	<div
		class="body"
		class:dragging
	>
		{#if folders.settingsOpen}
			<SettingsPage
				{display}
				addedLanguages={Object.keys(ws.catalogs)}
				{license}
			/>
		{/if}
		<main
			bind:this={mainEl}
			style:--split="{split}%"
			style:--rows="{rows}%"
			class="main {grid}"
			class:under-settings={folders.settingsOpen}
			onpointerdowncapture={notePane}
			onfocusincapture={notePane}
		>
			<!-- Hidden, not removed, when not shown: each editor keeps its undo history; order puts each in its pane. -->
			{@render editorPane(
				editors,
				SLOT[shownPanes.indexOf('editor')] ?? 'unshown'
			)}
			{#if shownPanes[0] === 'editor' && shownPanes[1] === 'editor'}
				{@render editorPane(editors2, SLOT[1])}
			{/if}
			{#if both && !stacked}
				<Splitter
					bind:value={split}
					bind:dragging
					min={MIN_SPLIT}
					max={100 - MIN_SPLIT}
					reset={DEFAULT_SPLIT}
					step={2}
					at={(e) => share(e, false)}
					label={t('app.resizeSplit')}
					ondock={dock}
					title={t('app.dockSplitTitle')}
					class="slot-2"
				/>
			{:else if both}
				<Splitter
					bind:value={rows}
					bind:dragging
					across
					class="slot-2"
					min={MIN_SPLIT}
					max={100 - MIN_SPLIT}
					reset={DEFAULT_ROWS}
					step={2}
					at={(e) => share(e, true)}
					label={t('app.resizeRows')}
					ondock={dock}
					title={t('app.dockSplitTitle')}
				/>
			{/if}

			{@render previewPane(
				true,
				`${SLOT[shownPanes.indexOf('preview')] ?? 'unshown'} printed`
			)}
			{#if shownPanes[0] === 'preview' && shownPanes[1] === 'preview'}
				{@render previewPane(false, `${SLOT[1]} screen-only`)}
			{/if}
			{#each shownPanes as pane, i (i)}
				{#if pane === 'files'}
					<section
						class="pane screen-only files-pane {SLOT[i]}"
						aria-label={t('app.paneFiles')}
						data-slot={i}
					>
						<FilesPane
							{folders}
							{settings}
							reveal={filesReveal}
							find={filesFind}
							ownPath={documentOpen && !folders.settingsOpen}
							onkeydown={upAFolder}
						/>
					</section>
				{:else if pane === 'outline'}
					<section
						class="pane screen-only {SLOT[i]}"
						class:faded={parsed.error}
						aria-label={t('app.paneOutline')}
						bind:this={outlinePane}
						data-slot={i}
						onclickcapture={startInBackground(showInEditor)}
					>
						{#if parsed.hasValue}
							<Outline
								value={parsed.value}
								{reveal}
								spellings={parsed.spellings}
								markPaths
								{find}
								locale={format.locale}
								ongo={(path) => goToHeading(path, outlinePane)}
							/>
						{:else}
							<p class="empty">{t('app.empty')}</p>
						{/if}
					</section>
				{:else if pane === 'structure'}
					<section
						class="pane screen-only {SLOT[i]}"
						class:faded={parsed.error}
						aria-label={t('app.paneStructure')}
						data-slot={i}
						onclickcapture={startInBackground(showInEditor)}
					>
						{#if parsed.hasValue}
							<DocumentStructure
								value={parsed.value}
								{find}
								locale={format.locale}
								reveal={structureReveal}
								markPaths
								schema={schemaText || undefined}
								schemaFiles={schemaRefFiles}
							/>
						{:else}
							<p class="empty padded">{t('app.empty')}</p>
						{/if}
					</section>
				{/if}
			{/each}
		</main>
	</div>
	<StatusBar
		find={finding}
		name={findingName}
		words={finding === filesFind
			? {
					auiOptions: parseAui(folders.listing?.auiOptions ?? '{}').auiOptions,
					format: settings.format
				}
			: settings}
		locale={format.locale}
		disabled={!findable}
		findHidden={finding === filesFind && folders.onShow?.id === HOME_FOLDER}
		bind:input={findInput}
		bind:dragging
		filled={filled !== undefined}
		onfill={fill}
		licensee={license.licensee}
		onlicense={() => folders.showSettings()}
	/>
	<!-- Asks before files or folders are deleted: one question at a time, above everything. -->
	<DeleteDialog />
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* A pane docked by the splitter's keys glides to its place (dock), quickly: the reader is
		   still pressing keys. */
		:global(::view-transition-group(*)) {
			animation-duration: 220ms;
			animation-timing-function: cubic-bezier(0.2, 0, 0, 1);
		}
		/* The app fills the window and its panes scroll, never the page: a wheel over something with
		   nothing left to scroll (a short list of matches) would move the whole app up. */
		@media screen {
			:global(html:has(.au-status-bar)) {
				overflow: hidden;
				overscroll-behavior: none;
			}
		}
		.app {
			position: relative;
			display: flex;
			flex-direction: column;
			height: 100dvh;
			background-color: var(--color-canvas);
			color: var(--color-ink);
			@media print {
				display: block;
				height: auto;
			}
		}
		.drop-target {
			pointer-events: none;
			position: absolute;
			inset: 0.75rem;
			z-index: 50;
			display: flex;
			align-items: center;
			justify-content: center;
			border: 2px dashed var(--color-accent-solid);
			border-radius: var(--radius-xl);
			background-color: color-mix(
				in oklab,
				var(--color-accent-soft) 80%,
				transparent
			);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 500;
			color: var(--color-accent);
		}

		/* Put away while a pane fills the window. */
		.header[hidden] {
			display: none;
		}
		.header {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			padding: 0.5rem 0.625rem;
			border-bottom: 1px solid var(--color-line);
			background-color: var(--color-surface);
			@media (width >= 40rem) {
				column-gap: 0.75rem;
				padding-inline: 1rem;
			}
		}
		.header :global(.header-icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		.header :global(.toggle-icon) {
			width: 1rem;
			height: 1rem;
		}
		.title {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 600;
			letter-spacing: -0.025em;
		}
		.home {
			display: flex;
			align-items: center;
			gap: 0.375rem;
			@media (hover: hover) {
				&:hover {
					text-decoration-line: underline;
				}
			}
		}
		.home :global(.logo) {
			width: 1.25rem;
			height: 1.25rem;
			border-radius: var(--radius-sm);
		}
		/* On a phone the logo alone leads the bar, leaving the path the room; screen readers still hear the name. */
		.home-name {
			@media (width < 40rem) {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		}

		.file-input {
			display: none;
		}

		.tools {
			margin-left: auto;
			display: flex;
			align-items: center;
			gap: 0.375rem;
			@media (width >= 40rem) {
				gap: 0.5rem;
			}
		}
		/* The settings, Export and its choices: drawn as the pane selects, in medium weight. */
		.settings-button {
			display: inline-flex;
			align-items: center;
			& :global(.icon) {
				width: 0.875rem;
				height: 0.875rem;
			}
			&[aria-pressed='true'] {
				background-color: var(--color-subtle);
			}
		}
		.tools :global(.header-button) {
			font-weight: 500;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.files-pane {
			display: flex;
			flex-direction: column;
			min-height: 0;
		}

		.body {
			position: relative;
			display: flex;
			min-height: 0;
			flex: 1;
			&.dragging {
				user-select: none;
			}
			@media print {
				display: block;
			}
		}

		.main {
			display: grid;
			min-height: 0;
			min-width: 0;
			flex: 1;
			grid-template-columns: repeat(1, minmax(0, 1fr));
			&.one {
				grid-template-rows: repeat(1, minmax(0, 1fr));
			}
			&.stacked {
				grid-template-rows: minmax(0, var(--rows)) auto minmax(0, 1fr);
			}
			&.side {
				grid-template-columns: minmax(0, var(--split)) auto minmax(0, 1fr);
				grid-template-rows: repeat(1, minmax(0, 1fr));
			}
			@media print {
				display: block;
			}
			/* Under the settings page: hidden, not removed, so the editors keep their undo history. */
			&.under-settings {
				display: none;
			}
		}
		.main > :global(.slot-2) {
			order: 2;
		}
		.pane {
			display: flex;
			min-height: 0;
			min-width: 0;
			flex-direction: column;
		}
		.slot-1 {
			order: 1;
		}
		.slot-3 {
			order: 3;
		}
		.unshown {
			display: none;
		}
		/* The preview prints whichever panes show. */
		.printed {
			@media print {
				display: block !important;
			}
		}
		.faded {
			opacity: 0.5;
		}

		.empty {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
			&.padded {
				padding: 0.5rem;
			}
		}

		.file-action {
			padding: 0.25rem 0.5rem;
			border-radius: var(--radius-sm);
			color: var(--color-accent);
			&:disabled {
				color: var(--color-muted);
			}
			@media (hover: hover) {
				&:not(:disabled):hover {
					background-color: var(--color-accent-soft);
				}
			}
		}
		.format,
		.reference {
			padding: 0.25rem 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.schema {
			position: relative;
			height: 100%;
		}
		/* Over the empty editor: says what the tab holds, and makes it. */
		.schema-empty {
			position: absolute;
			inset: 0;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 0.75rem;
			padding: 1rem;
			text-align: center;
			color: var(--color-muted);
			pointer-events: none;
			& button {
				pointer-events: auto;
			}
		}

		/* Also the Files pane's (FilesPane), inside a pane of this page. */
		.pane :global(.preview-scroll) {
			container-type: size;
			min-height: 0;
			flex: 1;
			overflow: auto;
			padding: 0.5rem 0.625rem;
			@media (width >= 48rem) {
				padding-inline: 1rem;
			}
			@media print {
				container-type: normal;
				overflow: visible;
				padding: 0;
			}
		}
		.pane :global(.preview-scroll .preview-fill) {
			min-height: calc(100% + 1rem);
			margin: -0.5rem -0.625rem;
			padding: 0.5rem 0.625rem;
			@media (width >= 48rem) {
				margin-inline: -1rem;
				padding-inline: 1rem;
			}
		}
		/* The viewer's floating tools (Maximize, the outline's toggle) stand in its 2rem gutter, which
		   the padding above would take: they then stuck out, and the preview scrolled sideways. */
		.pane :global(.preview-scroll .preview-fill:has(> .corner-tools)) {
			padding-right: 2rem;
		}
	}
</style>
