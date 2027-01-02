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
	import FolderTools from './FolderTools.svelte';
	import HeaderName from './HeaderName.svelte';
	import CursorPlace from './CursorPlace.svelte';
	import AuiPane from './AuiPane.svelte';
	import EditorIntro from './EditorIntro.svelte';
	import { auiStarters, cssStarters } from './editor-starters.ts';
	import RestoringBanner from './RestoringBanner.svelte';
	import DiskNotices from './DiskNotices.svelte';
	import SkippedFiles from './SkippedFiles.svelte';
	import SidecarProblems from '@arbitrary-ui/viewer/document/SidecarProblems.svelte';
	import ExportMenu from '@arbitrary-ui/viewer/render/ExportMenu.svelte';
	import ViewMenu from '@arbitrary-ui/viewer/render/ViewMenu.svelte';
	import {
		fillViewStatus,
		ViewStatus
	} from '@arbitrary-ui/viewer/document/view-status.svelte.ts';
	import PageSwitch from './PageSwitch.svelte';
	import PanelRail from './PanelRail.svelte';
	import PanelStrip from './PanelStrip.svelte';
	import PanelControls from './PanelControls.svelte';
	import { PANEL_KINDS, PANEL_LABEL, type PanelKind } from './panel-layout.ts';
	import { MainArea } from './main-area.svelte.ts';
	import { OpenDocument } from './open-document.svelte.ts';
	import { namesTogether } from './files-to-show.ts';
	import { loadKeptText, loadKeptWritten } from './kept-text.ts';
	import {
		comparisonToKeep,
		forgetComparison,
		keepComparison,
		loadKeptComparison
	} from './kept-comparison.ts';
	import { fitsBeside, type ShownInit } from './shown-doc.svelte.ts';
	import { keepTabShows, tabShowed } from './tab-shows.ts';
	import { showOnly } from '@arbitrary-ui/viewer/document/show-only';
	import ReopenBar from './ReopenBar.svelte';
	import { whyClosed } from './folder-kinds';
	import { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
	import { ValueEdits } from '@arbitrary-ui/viewer/document/value-edits.svelte.ts';
	import EditToggle from '@arbitrary-ui/viewer/render/EditToggle.svelte';
	import {
		EDITING_KEY,
		EditMode,
		notEditableIn
	} from '@arbitrary-ui/viewer/render/edit-mode.svelte.ts';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
	import { type SaveView } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
	import {
		cellChoices,
		readingOptions
	} from '@arbitrary-ui/viewer/document/cell-choices';
	import DocumentBars from '@arbitrary-ui/viewer/document/DocumentBars.svelte';
	import { fileLocaleOf } from '@arbitrary-ui/viewer/document/file-locale';
	import DocumentBody from '@arbitrary-ui/viewer/document/DocumentBody.svelte';
	import { sourceAt } from '@arbitrary-ui/core/input/combined-source';
	import { ownSchema } from '@arbitrary-ui/core/infer/schema/schema';
	import { schemaLeftOut } from '@arbitrary-ui/core/input/schema-note';
	import { toldBy } from '@arbitrary-ui/core/input/file-warnings';
	import { visitStart } from './visit-start.ts';
	import { followExampleLink, followLink, linkPlaces } from './follow-link.ts';
	import {
		cssSuggester,
		explainAt,
		keySuggester,
		shapeOf,
		problemMarks
	} from './editor-help.ts';
	import { Exporting } from './exporting.svelte.ts';
	import { sayExampleFailed } from './example-error.ts';
	import { syncAddress } from './address-sync.svelte.ts';
	import { WaitingLink } from './waiting-link.svelte.ts';
	import { glider } from './glide.ts';
	import { heldModifier } from './shortcuts.ts';
	import {
		typedUnwritten,
		writeTyped
	} from '@arbitrary-ui/viewer/render/open-fields';
	import { composing, typingIn } from '@arbitrary-ui/viewer/render/typing';
	import { onMac } from '@arbitrary-ui/viewer/render/key-list';
	import {
		enter,
		refocusAfterRedraw,
		rememberFocus,
		stepPlaces,
		watchInput
	} from './pane-cycle.ts';
	import { Folders } from './folders.svelte.ts';
	import { HOME_FOLDER, type ShownFolder } from './folder-view';
	import AskDialog from './AskDialog.svelte';
	import ExportFilesDialog from '@arbitrary-ui/viewer/export/ExportFilesDialog.svelte';
	import ComparedBar from './ComparedBar.svelte';
	import CompareOffer from './CompareOffer.svelte';
	import CompareWait from './CompareWait.svelte';
	import IconGitCompare from '~icons/lucide/git-compare';
	import NameDialog from './NameDialog.svelte';
	import PasteDialog from './PasteDialog.svelte';
	import { readPasted } from './paste';
	import { askName, askToSave } from './ask.svelte';
	import type { Side } from './sides.ts';
	import { askUtf8 } from './ask-utf8';
	import SchemaMadeBar from './SchemaMadeBar.svelte';
	import { examples, exampleGroups } from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	import {
		fieldNamesOf,
		parseAui,
		cellReading,
		type Path
	} from '@arbitrary-ui/core/infer/aui';
	import { withAuiEdits, entryOffset } from '@arbitrary-ui/core/infer/aui-edit';
	import {
		resolvedLanguage,
		type PlainKey
	} from '@arbitrary-ui/core/i18n/index';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { baseName, extensionOf } from '@arbitrary-ui/core/input/file-name';
	import {
		auiFilesUsed,
		ownKeys,
		type AuiFileUsed,
		documentOptions
	} from '@arbitrary-ui/core/input/sidecar-options';
	import { dataStem, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
	import { exampleFromLink, exampleLink } from '@arbitrary-ui/core/examples';
	import { resolve } from '$app/paths';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
	import {
		isLog,
		locate,
		pathAt,
		type TextFormat,
		type TextRange
	} from '@arbitrary-ui/core/infer/locate';
	import { altClickedValue } from '@arbitrary-ui/viewer/source';
	import type { Reveal } from '@arbitrary-ui/viewer/render/context';
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
	import { settleAll } from '@arbitrary-ui/core/input/settle';
	import { receiveFromExtension } from '@arbitrary-ui/core/input/handoff';
	import {
		load,
		loadJson,
		oneOf,
		remove,
		save
	} from '@arbitrary-ui/core/input/storage';
	import { pageTitle } from '@arbitrary-ui/viewer/export/page';
	import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
	import {
		DisplaySettings,
		pageStorage
	} from '@arbitrary-ui/viewer/settings.svelte.ts';
	import { anyMaximized } from '@arbitrary-ui/viewer/render/maximize.svelte.ts';
	import { providePicks } from '@arbitrary-ui/viewer/render/picks.svelte.ts';
	import { toast } from '@arbitrary-ui/viewer/render/toast';
	import { License } from '#web/license.svelte.ts';
	import changelogText from '../../../../../CHANGELOG.md?raw';
	import ChangelogDialog from '@arbitrary-ui/viewer/changelog/ChangelogDialog.svelte';
	import KeysDialog from '@arbitrary-ui/viewer/render/KeysDialog.svelte';
	import { appKeys, appPlaceOf } from './app-keys.ts';
	import { parseChangelog } from '@arbitrary-ui/core/changelog/changelog';
	import { ChangelogSeen } from '#web/changelog/changelog-seen.svelte.ts';
	import { sayUnhandledFailures } from '#web/say-unhandled.ts';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
	import SettingsPage from './SettingsPage.svelte';
	import Outline from '@arbitrary-ui/viewer/render/diagram/Outline.svelte';
	import DocumentStructure from '@arbitrary-ui/viewer/render/diagram/DocumentStructure.svelte';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import MarkdownStructure from '@arbitrary-ui/viewer/render/diagram/MarkdownStructure.svelte';
	import { formatCount, formatList } from '@arbitrary-ui/core/i18n/intl';
	import {
		DocumentFind,
		type Searchable
	} from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
	import ExampleChangedBar from './ExampleChangedBar.svelte';
	import Banner from './Banner.svelte';
	import EncodingNotice from './EncodingNotice.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import {
		Workspace,
		isCurrent,
		type Current,
		readsOnce,
		type Sidecar
	} from '#web/workspace/workspace.svelte.ts';
	import {
		MAX_DEPTH,
		MAX_FILES,
		openDrop,
		takeDrop,
		type Drop
	} from '#web/workspace/drop.ts';
	import { supported, takeHandedOver } from '#web/workspace/handover.ts';
	import FileDropTarget from '#web/FileDropTarget.svelte';
	import { DEFAULT_ROWS, DEFAULT_SPLIT, showsDocument } from './pane-layout.ts';
	import {
		type Address,
		readAddress,
		type FolderFile,
		type ViewState
	} from './address.ts';
	import LinkedFileBar from './LinkedFileBar.svelte';
	import { SAVED_EXTENSION } from './saved-extension.ts';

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
		tab2: 'arbitrary-ui:tab-2',
		example: 'arbitrary-ui:example',
		tab: 'arbitrary-ui:tab',
		current: 'arbitrary-ui:current',
		optionReference: 'arbitrary-ui:option-reference'
	};

	/** Holds what the address names: the file to open and the layout to show it in (see address.ts). */
	const address = readAddress(location.search);
	/** Holds the reader's own text the last visit kept (kept-text.ts); a remembered file's never is. */
	const kept = loadKeptText();
	/** Holds what the reader wrote on that text. */
	const keptWritten = kept && loadKeptWritten();
	/** Holds the remembered files compared last. */
	const keptComparison = loadKeptComparison();
	/** Says what the visit opens first: what the address links to, else what showed last. */
	const start = visitStart(
		address,
		location.search,
		{
			text: kept?.text ?? null,
			exampleId: load(STORE.example),
			comparison: !!keptComparison,
			tabShowed: tabShowed()
		},
		allExamples
	);
	/** Holds the example the document starts as: the one loaded, or the one the kept text came from. */
	const startExample =
		start.loadsExample || start.text !== null ? start.example : undefined;
	/**
	 * Says a linked file is on its way: the document stays blank, with nothing said of it, until that
	 * opens. Only where it can't does the visit show what it would have without the link.
	 */
	let awaiting = $state(!!start.linkedFile && !start.handedOff);
	/** The screen is wide enough for panes side by side. */
	const wideQuery = matchMedia('(min-width: 768px)');
	let wide = $state(wideQuery.matches);
	wideQuery.addEventListener('change', (e) => (wide = e.matches));
	/** Decides which panes the main area shows. */
	const area = new MainArea(
		{
			wide: () => wide,
			documentOpen: () => parsed.hasValue || emptyFile,
			madeFromFiles: () => madeFromFiles
		},
		address
	);

	/** Gives the keyboard to the line between the main area's panes (Alt+R), where there is one. */
	function focusSplitter(): boolean {
		const line = mainEl?.querySelector<HTMLElement>(
			':scope > [role=separator]'
		);
		line?.focus();
		return !!line;
	}

	/**
	 * Docks the panel at a side, from the arrow keys across the splitter (MainArea.dock). The panes glide
	 * to their new places: each keeps its element, so a name on it carries over. The new splitter keeps
	 * the keyboard.
	 */
	function dock(side: 'before' | 'after') {
		// The splitter isn't named: morphing a line across into a line down would stretch it over the
		// middle of the window. It fades into its new place with the rest of the page.
		glide(
			[
				[paneAt(area.docks), 'au-pane-moved'],
				[paneAt(1 - area.docks), 'au-pane-other']
			],
			async () => {
				area.dock(side);
				await tick();
				focusSplitter();
			}
		);
	}
	const glide = glider();

	/** Holds the reader's files and folders on disk. */
	const ws = new Workspace();
	/** Holds the license key, from the settings or a file beside a self-hosted copy, and its check. */
	const license = new License();
	/** Answers the dev server's ask for a key file: it holds none, and asking would only log a 404. */
	const noKeyFile: typeof fetch = () =>
		Promise.resolve(new Response(null, { status: 404 }));
	onMount(() =>
		inBackground(license.start(import.meta.env.DEV ? noKeyFile : undefined))
	);
	/** Holds what changed in each version, and which of it this browser has shown. */
	const changelog = new ChangelogSeen(parseChangelog(changelogText));
	/**
	 * Holds the version seen before the What's new dialog opened; unset while it is closed. An update
	 * that reaches the reader's setting opens it by itself.
	 */
	let changesSince = $state<{ since: string | null } | undefined>(
		changelog.updatedFrom ? { since: changelog.updatedFrom } : undefined
	);
	/** Holds what the editor's text reads as. */
	const parsed = new DocumentState();
	/** Holds what a visit that names no file starts its document as. */
	const unlinked = (): ShownInit => ({
		text: start.text ?? '',
		// What was written on the text comes back with it.
		...keptWritten,
		// Not what is left of a comparison, whose sides are gone.
		pasted:
			start.text !== null
			&& !kept?.name
			&& !startExample
			&& !keptWritten?.auiAround?.compared,
		// An example names the document only where it shows: loaded, or the text kept from it. A home
		// visit with nothing kept loads none, and an empty preview named after one would mislead.
		exampleId: startExample?.id ?? '',
		// The last visit's text reads as it did: an example edited away as that example's file
		// (`welcome.md`), a file opened once as that file.
		editedFrom: (start.text !== null && kept?.name) || undefined,
		keptAs: (start.text !== null && kept?.openedAs) || undefined,
		jumpedTo: address.at && { path: address.at, name: undefined },
		besideExample: startExample
	});
	/** Holds the document shown, and opens another in its place: each way in is one call there. */
	const od = new OpenDocument(
		{ ws, examples: allExamples, parsed },
		{
			opened: showOpenDocument,
			read: () => parse(shown.text),
			locale: () => format.locale,
			askUtf8: async (q) => {
				if (await askUtf8(q)) return true;
				// Back to the text, at the character that doesn't fit.
				inBackground(
					selectInEditor({ start: q.at, end: q.at + q.char.length })
				);
				return false;
			},
			askToSave
		},
		awaiting ? { awaited: true } : unlinked()
	);
	/** Holds what belongs to the document shown: its text and the files beside it, where it came from, its names. */
	const shown = $derived(od.shown);
	const onDisk = od.onDisk;
	/**
	 * The document is that text, made from the files' tags: it exists only as a preview. Editing
	 * the text changes nothing in the files, so no Data tab; the main area shows the preview alone,
	 * and the reader's panes come back with the next document.
	 */
	const madeFromFiles = $derived(
		shown.aboutOpened !== undefined && shown.text === shown.aboutOpened
	);
	/**
	 * Says a file is open and empty, which the panes say in place of a document. Not a markdown file: its preview
	 * says so itself, and takes the writing (Edit, Add text here).
	 */
	const emptyFile = $derived(
		(!!ws.current || shown.opened.length > 0)
			&& !shown.fromBytes
			&& !shown.text.trim()
			&& readerKindOf(shown.dataName ?? '') !== 'markdown'
	);
	/** Brings Files into view, where a folder opens, and makes it what the reader is at. */
	function showFilesPane() {
		area.showFiles();
		inFiles = true;
	}
	/** Brings the open document into view and makes it what the reader is at, as opening it does. */
	function showOpenDocument() {
		area.showDocument();
		inFiles = false;
		// Made here a moment ago, to be written.
		if (emptyFile && ws.current && ws.wasMade(ws.current)) writeInEmpty();
	}
	/** Opens the editor on an empty file, ready to type. */
	const writeInEmpty = startInBackground(() =>
		selectInEditor({ start: 0, end: 0 })
	);
	/** Names the panel `kind` and says what its buttons do; it can't move on a phone, which shows one pane. */
	const controlsOf = (kind: PanelKind) => ({
		name: t(PANEL_LABEL[kind]),
		dock: wide ? area.view.dock : undefined,
		ondock: () => area.toggleDock(),
		onclose: () => area.closePanel()
	});
	/**
	 * Says the folder's own tools (how it shows, New file) sit on the Files panel's strip: where Files is
	 * a panel showing a folder. As the page (nothing open) it has no strip, and its table's toolbar keeps them.
	 */
	const folderToolsAbove = $derived.by(
		() =>
			area.panel === 'files'
			&& !!folders.onShow
			&& folders.onShow.id !== HOME_FOLDER
	);
	/** Offers the panels the rail toggles: the preview only beside the structure, where it isn't the page. */
	const railKinds = $derived(
		PANEL_KINDS.filter((k) => k !== 'preview' || area.view.page === 'structure')
	);
	/** Lights the rail's toggle for what shows: the panel, or Files where it is the page (nothing open). */
	const railOpen = $derived(
		area.panel ?? (area.view.page === 'files' ? 'files' : undefined)
	);

	/**
	 * Shows or closes a panel from its key (Alt+1–4), and gives it the keyboard: the panel it opened,
	 * or the page where it closed one.
	 */
	async function togglePanelByKey(kind: PanelKind) {
		area.toggle(kind);
		await tick();
		const at = area.shown.includes(kind) ? kind : area.view.page;
		const pane = paneAt(area.shown.indexOf(at));
		if (pane) enter(pane);
	}
	/**
	 * Shows only the part of the document at `path`, picked in the outline or the structure, and brings
	 * the preview, which shows it, onto the page. Unset for markdown, which select doesn't reach.
	 */
	const showOnlyPart = $derived(
		parsed.format === 'markdown'
			? undefined
			: (path: Path) => {
					showOnly(viewEdits.choices, path);
					if (area.documentPage) area.pick('preview');
				}
	);

	/** Places a pane: the first before the splitter, the second after it. */
	const SLOT = ['slot-1', 'slot-3'];
	/** Finds the pane in a slot, where one shows there. */
	const paneAt = (slot: number) =>
		mainEl.querySelector<HTMLElement>(`:scope > .${SLOT[slot]}`);
	const editors = new Editors(oneOf<Tab>(load(STORE.tab), TAB_IDS, 'data'));
	/** Holds the second editor pane, when both panes are editors. */
	const editors2 = new Editors(
		oneOf<Tab>(
			load(STORE.tab2),
			TAB_IDS,
			editors.tab === 'data' ? 'aui' : 'data'
		)
	);

	/** Loads the example the visit starts on, where it starts on one. */
	function loadStartExample() {
		if (start.example && start.loadsExample)
			od.startExample(
				start.example,
				start.text !== null,
				() => !start.handedOff,
				// A first visit opens on Files alone: the example joins it, as one opened from there does.
				() => area.showDocument()
			).catch(sayExampleFailed);
	}
	if (!awaiting) loadStartExample();

	/**
	 * Saves text no file holds (pasted, an example) as a new file where the reader picks, then opens
	 * that file, so the next Ctrl+S saves to it.
	 */
	async function saveAsNew() {
		const doc = shown;
		const name = `${doc.exampleId || 'data'}.${SAVED_EXTENSION[parsed.format]}`;
		const at = await ws.saveNew(doc.text, name);
		if (at) await od.openSaved(at, doc);
	}

	/** Opens a file in the open document's folder from a link, at the heading it names. */
	async function openLinked(id: string, path: string, fragment?: string) {
		await od.openFile(
			{ id, path },
			{ linkedHeading: fragment ? { fragment } : undefined }
		);
	}

	/** Follows a link in the document shown: to a file shipped beside an example, else in the document's folder. */
	const openHere = async (
		href: string,
		through: OpensThrough = (open) => open
	) =>
		(await followExampleLink(
			shown.besideExample?.beside,
			href,
			through((files: File[]) => od.openFiles(files))
		)) ?? followLink(ws, href, through(openLinked));
	/** Runs what opens a link's file, and something around it. */
	type OpensThrough = <A extends unknown[]>(
		open: (...at: A) => Promise<void>
	) => (...at: A) => Promise<void>;
	/**
	 * Follows a link in the structure's list: the file it opens is to be read, so the preview takes the page. Back
	 * returns to the list as it was.
	 */
	const openFromStructure = (href: string) =>
		openHere(href, (open) => async (...at) => {
			const was = od.shown;
			const opened = await jumps.opening(async () => {
				await open(...at);
				return od.shown !== was;
			});
			if (opened && area.documentPage) area.pick('preview');
		});

	// The file open last time opens again, read fresh from disk, when the browser still allows it.
	// Read before the effect below runs, which clears it while nothing is open yet.
	const lastFile = loadJson(STORE.current, isCurrent, null);
	/** Holds what the visit opens again by itself: the comparison shown last, else the file. */
	const last = (():
		| {
				at: Current[];
				name: () => string;
				bringBack: () => Promise<boolean>;
				open: () => Promise<boolean | undefined>;
		  }
		| undefined => {
		const kept = start.reopensComparison && keptComparison;
		if (kept)
			return {
				at: kept.files,
				name: () => namesTogether(kept.files.map(nameOfRemembered)),
				bringBack: () => od.bringBackComparison(kept),
				open: () => od.openKeptComparison(kept)
			};
		if (!lastFile || !start.reopensLast) return undefined;
		return {
			at: [lastFile],
			name: () => nameOfRemembered(lastFile),
			bringBack: () => od.bringBack(lastFile),
			open: () => od.openFile(lastFile)
		};
	})();
	const nameOfRemembered = (at: Current) =>
		at.path ? baseName(at.path) : (ws.openedOf(at.id)?.entry.name ?? '');
	// Until the last visit's folders and file are back, say so rather than show nothing opened.
	let restoring = $state(true);
	/** Offers to go on without what's still restoring, once it has taken long enough to be stuck. */
	let restoreSkippable = $state(false);
	/** Sets how long the restore runs before the reader may skip the rest, in ms. */
	const SKIP_AFTER = 3000;
	onMount(() => {
		const offerSkip = setTimeout(() => (restoreSkippable = true), SKIP_AFTER);
		const stop = receiveFromExtension(
			(h) => inBackground(od.openText(h.text, h.name)),
			() => toast(t('app.handoffUnreadable'), undefined, { tone: 'error' })
		);
		// Pasted anywhere but into a field, the text opens as the document, as a dropped file does.
		const onPaste = (e: ClipboardEvent) => {
			// The editor took it, or refused it: a text too large to edit isn't an editable place.
			if (e.defaultPrevented) return;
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
			// A cell or a text of the document has the keyboard, and the reader is editing: it was meant for that.
			const on = at?.closest('.au-root');
			if (editing && canEdit && on && !on.closest('.files-pane')) {
				toast(t('app.pasteWhileEditing'), on);
				return;
			}
			takePasted(pasted);
		};
		document.addEventListener('paste', onPaste);
		// A refresh that showed a document shows it again, at any width: Home is listed in Files, and
		// doesn't come over it.
		const again = start.showedDocument && (!!start.text?.trim() || !!last);
		if (again) showOpenDocument();
		// The home page shows at once; the opened folders join it as they list.
		if (start.home) folders.showHome(!again);
		// A link to an example alone shows the example's folder in Files, as opening it from there does.
		else if (start.showsExampleFolder && start.example)
			folders.showExampleFolder(start.example.id);
		// A link to the settings opens them over it.
		if (start.home && address.settings) folders.showSettings();
		// The launch that opened the page waits in the queue until this takes it; later ones come here too.
		window.launchQueue?.setConsumer(({ files }) =>
			inBackground(openLaunched(files))
		);
		inBackground(
			(async () => {
				await ws.init();
				// Files picked or dropped on the landing page open as dropped here; the visit is on the home page.
				const handed = takeHandedOver();
				if (handed) await openDropped(handed);
				// The reader may have opened, pasted or typed something while the folders were listing: every
				// step from here on leaves that as it is (OpenDocument.leftToVisit).
				const { linkedFile } = start;
				const waiting =
					linkedFile && !start.handedOff && od.leftToVisit
						? await linkWait.tryOpen(linkedFile, bringBack)
						: undefined;
				// The linked file didn't open.
				if (awaiting && !ws.current && od.leftToVisit) {
					od.showUnlinked(unlinked());
					startedWith = shown;
					loadStartExample();
				}
				awaiting = false;
				// A link to a folder shows it once the folders are listed.
				if (start.showsPlace && address.place) {
					const wanted = () => od.leftToVisit;
					if (wanted()) await showAddress(address, undefined, wanted);
					else await folders.showPlace(address.place, wanted);
				}
				// A link's file that can't open yet leaves the page as a visit without it opens.
				if (last && !ws.current && !shown.exampleId) {
					const opened = await reopenLast(last);
					// What a refresh showed doesn't open, or the browser asks first: Home says so.
					if (again && !opened && od.leftToVisit && !start.text?.trim())
						showFilesPane();
				}
				if (od.leftToVisit) linkWait.wait(waiting);
				// Dev only: the files the address names with ?devfile=, over whatever came back.
				const dev = await devFiles(location.search);
				if (dev.length) await od.openFiles(dev);
			})().finally(() => {
				restoring = false;
				awaiting = false;
			})
		);
		return () => {
			stop();
			document.removeEventListener('paste', onPaste);
			clearTimeout(offerSkip);
		};
	});
	/**
	 * Holds the remembered file shown last, or files compared, on a visit whose browser asks before the page reads
	 * them again: Home offers them, and the click asks and opens them. Ends when something else opens.
	 */
	let reopenOffer = $state.raw<{
		last: NonNullable<typeof last>;
		name: string;
		over: unknown;
	}>();
	$effect(() => {
		if (reopenOffer && shown !== reopenOffer.over) reopenOffer = undefined;
	});

	/** Opens a file as the visit starts: not over what the reader did meanwhile. */
	const bringBack = async (at: Current) => void (await od.bringBack(at));

	/**
	 * Opens what showed last, a remembered file or files compared, where the browser still lets the page read it;
	 * offers it for a click where it asks first. One forgotten, deleted or moved since opens nothing, unsaid:
	 * Files shows it as gone. True where it opened.
	 */
	async function reopenLast(was: NonNullable<typeof last>): Promise<boolean> {
		if (!od.leftToVisit) return false;
		const views = was.at.map(({ id }) => ws.openedOf(id));
		// Asking again on a click wouldn't help: Home marks it.
		if (views.some((o) => o?.silent)) return false;
		const access = views.map((o) => o?.access);
		if (access.every((a) => a === 'granted'))
			return was.bringBack().catch(() => false);
		if (access.every((a) => a === 'granted' || a === 'prompt'))
			reopenOffer = { last: was, name: was.name(), over: shown };
		return false;
	}

	// The last file forgotten (or the folder it is in) is no longer offered, nor opened on a later visit.
	ws.onForgotten((id) => {
		if (reopenOffer?.last.at.some((c) => c.id === id)) reopenOffer = undefined;
		if (loadKeptComparison()?.files.some((c) => c.id === id))
			forgetComparison();
		if (loadJson(STORE.current, isCurrent, null)?.id === id)
			remove(STORE.current);
	});

	/** Asks the browser to read what is offered again, from the reader's click, and opens it. */
	async function takeReopenOffer() {
		const offer = reopenOffer;
		if (!offer) return;
		for (const id of new Set(offer.last.at.map((c) => c.id))) {
			const view = await ws.reconnect(id);
			const why = view && whyClosed(view);
			if (why) {
				toast(why, undefined, { tone: 'warn' });
				return;
			}
		}
		if (await offer.last.open().catch(() => false)) reopenOffer = undefined;
	}

	/** Holds the document the visit started with: until another opens, the last file stays remembered. */
	let startedWith = od.shown;
	// Remembers the remembered file shown, or files compared, for the next visit to open again; it stays until
	// another document opens in its place, or it is forgotten (closed).
	$effect(() => {
		const compared = comparisonToKeep(shown);
		if (ws.current) save(STORE.current, stringify(ws.current));
		else if (shown !== startedWith) remove(STORE.current);
		if (compared) keepComparison(compared);
		else if (ws.current || shown !== startedWith) forgetComparison();
	});
	// Remembers whether this tab shows Home or a document, so a refresh on Home stays there. Not while
	// the visit is still coming back, or offers its last file: that would read as a choice of Home.
	$effect(() => {
		const onHome =
			folders.onShow?.id === HOME_FOLDER
			&& !documentOpen
			&& !folders.settingsOpen;
		if (!restoring && !reopenOffer) keepTabShows(onHome ? 'home' : 'document');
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
	const linkWait = new WaitingLink(
		ws,
		async (at) => void (await od.openFile(at)),
		() => stringify([ws.current ?? null, shown.exampleId, shown.opened.length])
	);

	/** Opens the example `id` names, once its files are loaded (OpenDocument.openExample). */
	async function pickExample(id: string, byApp?: boolean) {
		const e = allExamples.find((x) => x.id === id);
		if (e) await od.openExample(e, byApp);
	}

	let fileInput: HTMLInputElement;

	/**
	 * Opens what was dropped: a folder as Open folder opens it, files as Open files… does; where the
	 * browser can't keep them, read once, and a folder's files said to be, with what its limits
	 * left out.
	 */
	async function openDropped(drop: Drop) {
		const opens = await openDrop(ws, drop);
		if (!opens) return;
		if ('folder' in opens) folders.show(opens.folder, '');
		else if ('open' in opens) {
			const { id, path } = opens.open;
			// A folder dropped to pick the other side from: which of its files is the reader's to say.
			if (od.waiting && path !== undefined) folders.show(id, '');
			else await od.openFile(opens.open);
		} else if ('compare' in opens) await od.openRemembered(opens.compare);
		else {
			const { once, folders, cut } = opens;
			await od.openFiles(once, folders.length === 1 ? folders[0] : undefined);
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

	/** Shows folders as tables of their files: the home page, the examples, a folder opened. */
	const folders = new Folders(
		ws,
		{
			text: () => shown.text,
			exampleId: () => shown.exampleId,
			nothingOpen: () =>
				!restoring
				&& !od.examplePending
				&& !ws.current
				&& !shown.exampleId
				&& !shown.opened.length
				&& !shown.text.trim(),
			mayClose: (id) => od.mayClose(id),
			showFilesPane,
			showDocumentHere: () => area.showDocumentInFilesPlace(),
			// A file or example clicked again while it is the document shows it as it is: not read anew,
			// its edits kept, nothing in the top bar going away and coming back.
			openDoc: async (at) => {
				if (ws.current?.id === at.id && ws.current.path === at.path)
					showOpenDocument();
				else await od.openFile(at);
			},
			openExample: (id, byApp) => {
				if (id === shown.exampleId && parsed.hasValue)
					return Promise.resolve(showOpenDocument());
				return pickExample(id, byApp);
			},
			showFiles: (read, unreadable, folder, folderAui, remembered, left) =>
				od.openRead(read, unreadable, folder, folderAui, { remembered, left }),
			pickFiles,
			paste,
			numberLocale: () => format.locale,
			showChangelog: () => (changesSince = { since: changelog.open() }),
			changelogUnseen: () => changelog.unseen
		},
		groups
	);

	/** Closes the document before everything is forgotten; false where the reader stays on its unsaved changes. */
	async function closeDocument() {
		if (!(await od.mayClose())) return false;
		// Left dirty, it would have the browser ask again as the page reloads, everything forgotten by then.
		od.closeAll();
		return true;
	}

	/**
	 * Saves what shows (Ctrl+S), with what is typed in a field still open. Not where the file can't take that: the
	 * field says why.
	 */
	async function saveShown() {
		if (typedUnwritten() && !(await writeTyped({ stay: true }))) return;
		if (ws.current) await onDisk.save();
		else if (shown.comparison) toast(t('app.comparisonNotSaved'));
		else if (shown.text.trim()) await saveAsNew();
	}

	/** Opens a pasted text as the document, however it was pasted: Ctrl+V, or Home's Paste. */
	function takePasted(text: string) {
		inBackground(od.openText(text));
	}
	/** Opens the text on the clipboard, from a click. */
	async function paste() {
		const was = od.shown;
		const text = await readPasted();
		// Something else opened while the browser asked about the clipboard: it stays.
		if (text === undefined || od.shown !== was) return;
		if (text.trim()) takePasted(text);
		else toast(t('app.pasteEmpty'));
	}
	/** Asks for files: one opens, several compare; where the browser can't keep them, read once. */
	async function pickFiles() {
		if (!supported()) return fileInput.click();
		const { picked, once } = await ws.pickFiles();
		if (once) await openOnce(once);
		else await od.openRemembered(picked);
	}
	/** Opens files the system opened with the installed app ("Open with"), as files picked here are. */
	async function openLaunched(handles: readonly FileSystemHandle[]) {
		const files = handles.filter(
			(h): h is FileSystemFileHandle => h.kind === 'file'
		);
		if (!files.length) return;
		if (readsOnce(files)) return openOnce(files);
		const picked = await ws.addFiles(files);
		if (picked.length > 1) return od.openRemembered(picked);
		// One the page may not keep, or not open as kept, it reads once rather than show nothing.
		if (!picked[0] || (await od.openFile(picked[0])) === false)
			await openOnce(files);
	}
	/** Reads files the app can't all keep once, as a drop of them opens (readsOnce). */
	async function openOnce(handles: readonly FileSystemFileHandle[]) {
		const { read, unreadable } = await settleAll(
			handles,
			(h) => h.name,
			(h) => h.getFile()
		);
		await od.openFiles(read, undefined, unreadable);
	}

	/**
	 * Shows what Back or Forward lands on: its place, then where you were in its panes when you jumped
	 * from it (`view`), else the value it was a jump to (`at`). `wanted`: as showPlace has it.
	 */
	async function showAddress(
		a: Address,
		view?: ViewState,
		wanted?: () => boolean
	) {
		// Asked before anything moves: staying leaves the panes as they are, the editor among them.
		if (view?.comparison !== undefined && !(await od.mayClose())) return;
		// The document may stay and only its pane go, with the field open in it.
		if (typedUnwritten() && !(await writeTyped())) return;
		const left = od.shown.text;
		const was = od.shown;
		const panesWas = area.panes;
		const leaves = namesAnother(a);
		await showPlace(a, wanted);
		// The reader chose to stay, for changes not saved: on the page as it was, the text typed in still beside it.
		if (leaves && od.shown === was && !linkWait.waiting) {
			area.restore(panesWas);
			return;
		}
		if (view?.comparison !== undefined)
			await od.reopenComparison(view.comparison, left);
		shown.jumpedTo = a.at && { path: a.at, name: shown.shownName };
		if (!view && !a.at) return;
		const panes = view?.panes ?? a.panes;
		if (panes) area.restore(panes);
		await tick();
		// The panes just put back draw their document first.
		await new Promise(requestAnimationFrame);
		if (view) restoreView(view);
		else if (a.at) revealAt(a.at);
	}

	/** Tells whether an address names another document than the one open. */
	function namesAnother(a: Address): boolean {
		const e = a.example && exampleFromLink(allExamples, a.example);
		if (e) return e.id !== shown.exampleId;
		const open = shownInFolder;
		return (
			!!a.inFolder
			&& (open?.folder !== a.inFolder.folder || open.file !== a.inFolder.file)
		);
	}

	/**
	 * Shows the place an address names: the folder in Files, then the document (an example, a file in
	 * a folder), which a phone shows in Files' place; the home page where it names neither. No document
	 * once `wanted` says no, while the folder was shown.
	 */
	async function showPlace(a: Address, wanted: () => boolean = () => true) {
		if (a.settings) return folders.showSettings();
		const inFiles = !!a.place && (await folders.showPlace(a.place, wanted));
		if (!wanted()) return;
		// The document named open already (Back to it beside Files, Forward to it on a phone) shows again
		// as it is, not read anew.
		const e = a.example && exampleFromLink(allExamples, a.example);
		if (e) {
			if (e.id === shown.exampleId) area.showDocument();
			else {
				await pickExample(e.id);
			}
			return;
		}
		if (a.inFolder) {
			const open = shownInFolder;
			if (open?.folder === a.inFolder.folder && open.file === a.inFolder.file)
				area.showDocument();
			else await linkWait.open(a.inFolder);
			return;
		}
		if (!inFiles) folders.showHome();
	}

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
	providePicks(display.picks);
	display.apply();

	/** Remembers what the last read was of: the document, its text and its name, to read each once. */
	let readOf: { doc: unknown; text: string; name: string | undefined } = {
		doc: undefined,
		text: '',
		name: undefined
	};
	/** Holds the columns the last read took as versions and as lists (cellReading). */
	let readCells = cellReading({});
	/** Reads `src` as the document; a long markdown text checked first reads the editor's text by then. */
	function parse(src: string) {
		readOf = { doc: shown, text: src, name: shown.dataName };
		parsed.readText(
			{
				text: src,
				name: shown.dataName,
				fromBytes: shown.fromBytes,
				options: {
					missing: display.missing,
					...readCells
				}
			},
			() => parse(shown.text)
		);
	}
	/** Reads what was typed since the last read, so an export goes by the text as it is now. */
	function readNow() {
		if (readOf.text !== shown.text) parse(shown.text);
	}
	/** Makes the data's schema in the Schema tab. */
	function makeSchema() {
		readNow();
		return exporting.makeSchemaInTab();
	}
	// The columns the options read as versions or as lists, and whether the first line is the header,
	// change what a CSV's cells read as: read the text again when they change, by the aui file or a
	// click not saved yet, not on every edit of either.
	$effect(() => {
		const cells = cellReading(readingOptions(choicesBase, viewEdits.choices));
		if (cells.key === readCells.key) return;
		readCells = cells;
		untrack(() => parse(shown.text));
	});
	// The reader's words for a missing value change what a table's cells read as: read the text again
	// when they change, not when the page starts (it has just read it).
	let readWith = display.missingText;
	$effect(() => {
		const words = display.missingText;
		if (words === readWith) return;
		readWith = words;
		untrack(() => parse(shown.text));
	});

	// A link to a file, a reload of one, or a response the extension hands over says nothing of Files:
	// once in view it shows the open file's folder, else Home.
	$effect(() => {
		if (restoring || !filesShown || folders.onShow || folders.asked) return;
		untrack(() => folders.showFolderOf(ws.current));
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
			|| typingIn(e)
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
		const hit = altClickedValue(
			e,
			shown.text,
			parsed.format,
			parsed.value,
			parsed.reading
		);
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
			&& (area.shown.includes('preview') || area.shown.includes('outline'));
		if (hit.range && (area.shown.includes('editor') || !answered))
			await selectInEditor(hit.range, from);
	}

	/**
	 * Opens the file of files compared that a value at `path` came from, its value selected in the
	 * editor: a file the app remembers as itself, a file dropped as the file read. False where the
	 * value is in no one file (an item of a comparison is in each) or the comparison was edited.
	 */
	async function showInComparedFile(path: Path, from: Element) {
		const c = shown.comparison;
		if (!c?.sources || !c.inputs || c.text !== shown.text) return false;
		const hit = sourceAt({ sources: c.sources }, c.inputs, path);
		if (!hit) return false;
		const { path: filePath } = c.inputs[hit.index];
		const remembered = shown.remembered.find(
			(at) => ws.nameOf(at) === hit.name && at.path === filePath
		);
		const read = shown.opened.find(
			(f) => f.name === hit.name && f.path === filePath
		);
		if (!remembered && !read) return false;
		// The comparison is the step Back returns to (keepComparison), the file it opens part of it.
		// Kept before the file replaces it.
		const opening = Promise.withResolvers<void>();
		jumped(hit.path, from, opening.promise);
		try {
			if (remembered) await od.openFile(remembered);
			else await od.openRead([read!]);
		} finally {
			opening.resolve();
		}
		shown.jumpedTo = { path: hit.path, name: shown.shownName };
		if (hit.range) await selectInEditor(hit.range, from);
		return true;
	}

	/** Finds the pane an element sits in: 0 or 1, as the panes number them. */
	const slotOf = (el: Element | undefined): 0 | 1 | undefined => {
		const slot = el?.closest<HTMLElement>('[data-slot]')?.dataset.slot;
		return slot === '0' || slot === '1' ? (Number(slot) as 0 | 1) : undefined;
	};

	/** Says both panes are editors, each with a tab of its own. */
	const twoEditors = $derived(area.shown.every((p) => p === 'editor'));
	/** Finds the editor pane that shows the data: the second when it already does, else the first. */
	const dataEditors = () =>
		twoEditors && editors2.tab === 'data' && editors.tab !== 'data'
			? editors2
			: editors;

	/** Selects `range` in the data editor, opening it beside the pane `from` sits in if it's hidden. */
	async function selectInEditor(range: TextRange, from?: Element) {
		area.jumpTo('editor', slotOf(from));
		const pane = dataEditors();
		pane.tab = 'data';
		await tick();
		pane.of.data?.select(range.start, range.end);
	}

	/**
	 * Opens an aui file the note above the document names: the data's own in its tab, at the `files`
	 * entry when the note names one; the folder's `aui.json` as a file of the opened folder.
	 */
	async function openAui(f: AuiFileUsed) {
		if (f.kind === 'folder') {
			const at = ws.current;
			if (at) await od.openRemembered([{ id: at.id, path: f.file }]);
			return;
		}
		area.jumpTo('editor');
		const pane = dataEditors();
		pane.tab = 'aui';
		await tick();
		const start =
			f.entry === undefined
				? undefined
				: entryOffset(shown.written.aui, f.entry);
		if (start !== undefined) pane.of.aui?.select(start, start);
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
		const range = locate(shown.text, path, format, parsed.reading);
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
		if (area.shown.includes('preview') || !from) {
			if (from) jumped(path, from);
			revealPath(path);
		} else selectPathInEditor(path, from);
	}

	/** Shows the preview at a part of a markdown file picked in its structure; Back returns to the structure. */
	function jumpFromStructure(path: Path) {
		const from = paneAt(area.shown.indexOf('structure'));
		if (from) jumped(path, from);
		if (area.documentPage) area.pick('preview');
		revealPath(path);
	}

	/** Holds the value a link named (`at`), until its document shows: then the panes bring it into view. */
	let linkedAt = address.at;
	$effect(() => {
		if (!linkedAt || !parsed.hasValue) return;
		const path = linkedAt;
		linkedAt = undefined;
		untrack(() => {
			shown.jumpedTo = { path, name: shown.shownName };
			revealAt(path);
		});
	});

	/**
	 * Makes a jump to `path` from the pane `from` sits in a step Back returns from: the history entry
	 * you are in keeps where you are now, and the address names the value.
	 */
	function jumped(path: Path, from: Element, opening?: Promise<unknown>) {
		const slot = slotOf(from);
		jumps.jump(
			viewNow(),
			slot === undefined ? 'other' : area.shown[slot],
			opening
		);
		shown.jumpedTo = { path, name: shown.shownName };
	}

	/** Tells whether there is a document to compare with another; files compared already are the comparison. */
	const comparable = $derived.by(
		() => documentOpen && parsed.hasValue && !shown.comparison
	);
	/** Waits, above the document, for the text or file to compare it with. */
	function startCompare() {
		if (!comparable) return;
		if (area.view.page !== 'preview') area.pick('preview');
		showOpenDocument();
		od.startCompare();
	}

	/** Asks for a new name for a side of the comparison shown. */
	const renameSide = (side: Side) =>
		askName({
			title: t('common.newNameFor', { name: side.key }),
			yes: t('common.rename'),
			typed: side.key,
			picked: side.key.length,
			use: async (name) => {
				const problem = od.sideNameProblem(side, name);
				if (problem === undefined) await od.renameSide(side, name);
				return problem;
			}
		});

	/** Opens a side of the comparison shown by itself, a step Back returns from. */
	async function openSide(side: Side) {
		const opening = Promise.withResolvers<void>();
		jumps.jump(viewNow(), 'other', opening.promise);
		try {
			await od.openSide(side);
		} finally {
			opening.resolve();
		}
	}

	/** Finds the preview's scrolling box, where one shows. */
	const previewScroller = () =>
		[...document.querySelectorAll<HTMLElement>('.preview-scroll')].find((el) =>
			el.checkVisibility()
		);

	/** Tells where you are in the panes: their layout, the preview's scroll, the data editor's selection. */
	const viewNow = (): ViewState => ({
		panes: area.panes,
		preview: previewScroller()?.scrollTop,
		editor: dataEditors().of.data?.place(),
		linked: linkedView?.place(),
		comparison: od.keepComparison()
	});

	/** Puts the preview's scroll and the data editor's selection back where `viewNow` found them. */
	function restoreView(view: ViewState) {
		const scroller = previewScroller();
		if (scroller && view.preview !== undefined)
			scroller.scrollTop = view.preview;
		if (view.editor) dataEditors().of.data?.restore(view.editor);
		if (view.linked && linkedView)
			inBackground(linkedView.restore(view.linked));
	}
	/** Holds the list of a markdown file's links, where the structure shows one. */
	let linkedView = $state<ReturnType<typeof MarkdownStructure>>();

	/** Brings the value at `path` into view in every pane that shows the document, opening none. */
	function revealAt(path: Path) {
		revealPath(path);
		const range =
			dataShown && locate(shown.text, path, parsed.format, parsed.reading);
		if (range) dataEditors().of.data?.select(range.start, range.end);
	}

	/** Holds what the preview should bring into view: the value a jump from the editor, outline or a link names, or the match found. */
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
	/** Says the list of a markdown file's links is what shows of the document: the find then looks through its names. */
	const listShows = $derived(
		parsed.value instanceof MarkdownDoc
			&& area.shown.includes('structure')
			&& !area.shown.includes('preview')
	);
	/** Holds the names that list has, for the value it was made of. */
	let listed = $state.raw<{ of: unknown } & Searchable>();
	$effect(() => {
		// The find covers what the preview shows: a match outside the selected part couldn't be shown, and one a
		// mask covers would tell what it hides. Until the preview has a new document's, the last one's stays.
		const s = listShows ? listed : shown.searchable;
		if (!s || s.of !== parsed.value) return;
		untrack(() => find.setDocument(s.value, undefined, s.scope, s.masks));
	});
	$effect(() => {
		const c = find.current;
		// A match in the list is a name's place in it, not one in the document.
		if (c && !untrack(() => listShows))
			untrack(() => revealPath(c.path, c.occurrence));
	});
	/** Says the Files pane shows: the folder being browsed. */
	const filesShown = $derived(area.arranged.includes('files'));
	/** Picks where the files that couldn't be read are named: over the document, else over Files, else over all. */
	const skippedIn = $derived.by(() => {
		if (folders.settingsOpen) return 'top';
		if (area.shown.includes('preview')) return 'preview';
		return area.shown.includes('files') ? 'files' : 'top';
	});
	/** Says a pane shows the document: the editor, the preview, the outline or the structure. */
	const documentShown = $derived(area.arranged.some(showsDocument));
	/**
	 * Remembers whether the reader is at Files rather than the document: the pane last clicked or gone
	 * into, else what opened last there (a folder, or a document). The status bar's find and the top
	 * bar's path follow it.
	 */
	let inFiles = $state(true);
	/** Says the reader is at Files: in use last, or the only pane showing something. */
	const atFiles = $derived(
		filesShown && (inFiles || !documentShown || !(parsed.hasValue || emptyFile))
	);
	/** Says a pane shows an open document: the top bar names it, and Files carries its own path. */
	const documentOpen = $derived(
		documentShown && (parsed.hasValue || emptyFile)
	);
	/**
	 * Picks the path in the top bar: the settings page's while it shows; the open document's while a
	 * pane shows one (empty for one from no folder: its name then); else where Files is. A click in
	 * Files leaves it as it is: Files has its own path while the document shows.
	 */
	const headerTrail = $derived(
		folders.settingsOpen || !documentOpen ? folders.trail : folders.docTrail
	);
	/** Names what the page shows, for the tab's title: the document, the settings or the folder; Home has none. */
	const pageName = $derived.by(() => {
		if (documentOpen && !folders.settingsOpen) return shown.shownName;
		return folders.settingsOpen || folders.onShow?.id !== HOME_FOLDER
			? folders.trail.at(-1)?.name
			: undefined;
	});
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
		if (slot) area.workedIn = slot.classList.contains('slot-1') ? 0 : 1;
	}
	/** A pane shows the data or a folder, not only an editor: the status bar's find has something to find in. */
	/** Holds the place the keyboard was in when `?` opened the list of keys; unset while it's closed. */
	let keysHere = $state<string>();
	const findable = $derived(
		area.shown.some(
			(p) =>
				p === 'files' || p === 'preview' || p === 'outline' || p === 'structure'
		)
	);
	/** Holds the status bar's find box, for Ctrl+F to go to. */
	let findInput = $state<HTMLInputElement>();
	/** Holds whether the options reference beside the aui file's editor is shown, as the reader last left it. */
	let optionReference = $state(load(STORE.optionReference) === 'on');
	$effect(() => {
		if (optionReference) save(STORE.optionReference, 'on');
		else remove(STORE.optionReference);
	});
	/** Jumps from the data editor `from` to the value at `offset`, in the preview beside it. */
	function showInPreview(offset: number, from: Element) {
		const path = pathAt(shown.text, offset, parsed.format, parsed.reading);
		jumped(path, from);
		// The outline follows the cursor as well as the preview does.
		area.jumpTo(
			area.panes.includes('outline') ? 'outline' : 'preview',
			slotOf(from)
		);
		revealPath(path);
	}

	parse(untrack(() => shown.text));
	debounced(
		() => shown.text,
		// Parsing 10 MB takes ~15 ms, so large documents wait longer for typing to pause.
		// Text that arrived whole, from an example or a file, isn't being typed: no wait.
		(src) =>
			src === untrack(() => shown.arrived)
				? 0
				: 150 + Math.min(1000, src.length / 20_000),
		(src) => {
			// A document that opened was read as it did (OpenDocument's host.read): not again.
			if (readOf.doc !== shown || readOf.text !== src) parse(src);
			od.typed();
		}
	);

	// What the text reads as depends on its file's name too (`.md` is markdown). The file a document
	// is read under can come after its text was read, with the same text, which the parse above never
	// reads again; an example edited away loses its name: a new name reads it again.
	$effect(() => {
		const name = shown.dataName;
		if (name === readOf.name) return;
		untrack(() => parse(shown.text));
	});

	/** Holds what the reader chose in the preview, and those choices as edits: the document's own, so another starts with none. */
	const viewEdits = $derived(shown.written.viewEdits);

	/** Holds whether the reader is editing: from one document to the next, and for the next visit. */
	const editMode = new EditMode({ load, save }, () => valueEdits.finish());
	const editing = $derived(editMode.on);

	/** Remembers the document last asked about: with Edit on already as it opened, its first change asks. */
	let refusalAsked: unknown;

	/** Says so where the browser won't let the page save the open file: as Edit goes on, or at the first change. */
	function sayIfRefused() {
		refusalAsked = shown;
		if (!ws.current) return;
		inBackground(
			ws.saveRefusedHere().then((name) => {
				if (name)
					toast(t('files.editBlocked', { name }), undefined, {
						ms: 12000,
						tone: 'warn'
					});
			})
		);
	}

	/** Says why the preview may not change the document's values in its text, for the pencil to; undefined where it may. */
	const notEditable = $derived(
		notEditableIn({
			writes: shown.writesInPlace,
			hasValue: parsed.hasValue,
			value: parsed.value,
			format: parsed.format,
			fromBytes: !!shown.fromBytes,
			compared: !!shown.comparison,
			// Save writes the whole text over the file, whatever was added to it since.
			savesOver: true
		})
	);
	const canEdit = $derived(!notEditable);
	// One per document: what was changed in another one isn't this one's to take back. It works on
	// the text the value was read from, which typing may have left behind; `write` checks the text now.
	const valueEdits = $derived.by(() => {
		const doc = shown;
		return new ValueEdits(() => ({
			on: editing && canEdit,
			text: parsed.readFrom ?? '',
			format: parsed.format,
			value: parsed.value,
			name: doc.dataName,
			reading: parsed.reading,
			write: (c) => {
				if (refusalAsked !== doc) sayIfRefused();
				return Promise.resolve(od.write(c));
			},
			renamed: (r, line) => od.renamed(doc, r, line)
		}));
	});

	// An example keeps what the reader changes in its tables at once: there's no file to write, and
	// its own options are a click away (ExampleChangedBar). A file waits for Save view, unless the
	// reader chose to save at once. (A folder's table in Files keeps its own, per folder: FilesPane.)

	/** Holds the aui file read with the files compared that keeps their rules, and how many it holds. */
	const rulesFrom = $derived(shown.comparison ? shown.rulesFrom : undefined);
	/** Names the aui file Save view writes into; a comparison has none until one is picked. */
	const savesInto = $derived(
		shown.comparing
			? (shown.written.rulesName ?? ws.rulesFor(shown.compared)?.name)
			: shown.auiName
	);
	/** In a comparison, only Save view writes its rules file: on a click, or at once while the file is known. */
	const saveView = $derived<SaveView>({
		file: savesInto,
		invalid: shown.auiRead.invalid,
		// With no aui file yet, a click has to say where it goes: the button stays amber until then.
		atOnce:
			!!shown.exampleId
			|| (display.savesView
				&& !ws.auiUnplaced
				&& !shown.savesNowhere
				&& !(shown.comparing && !savesInto)),
		waits: od.optionsWait,
		nowhere: shown.savesNowhere ? t('app.comparisonHasNoFile') : undefined,
		save: (edits, how) => {
			untrack(() => od.saveView(edits, fromSidecars.sources, !how?.atOnce));
			if (how?.always) display.savesView = true;
		}
	});
	/** Lists the aui files the shown document's options come from; none for an example, nor its own before there is one. */
	const auiFilesShown = $derived.by(() =>
		shown.exampleId
			? undefined
			: auiFilesUsed(fromSidecars.sources).filter(
					(f) =>
						f.kind !== 'own'
						|| !(ws.auiUnplaced || (shown.comparing && !savesInto))
				)
	);
	/** Holds what the header's Save view button shows. */
	const viewStatus = new ViewStatus();
	$effect(() =>
		fillViewStatus(viewStatus, {
			saveView,
			edits: viewEdits,
			auiFiles: auiFilesShown,
			openAui: (f) => inBackground(openAui(f)),
			fileLocale: fileLocaleOf(parsed.read, choicesBase, viewEdits.choices)
		})
	);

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
		ready: () => !restoring && !od.exampleArriving && !folders.arriving,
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
				panes: area.panes,
				stacked: area.stacked,
				at:
					documentShown && shown.jumpedTo?.name === shown.shownName
						? shown.jumpedTo?.path
						: undefined
			};
		},
		view: viewNow,
		show: showAddress
	});
	// Not while a linked file is on its way: what the last visit left is still the one to go back to.
	$effect(() => {
		if (!shown.awaited) save(STORE.example, shown.exampleId);
	});
	$effect(() => save(STORE.tab, editors.tab));
	$effect(() => save(STORE.tab2, editors2.tab));
	/** A shown editor pane has the data open. */
	const dataShown = $derived(
		(area.shown.includes('editor') && tabOf(editors) === 'data')
			|| (twoEditors && tabOf(editors2) === 'data')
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
			aui: shown.auiRead,
			folders: shown.auiAround.folderAui,
			compared: shown.auiAround.compared,
			parts: shown.auiAround.parts,
			stated: shown.auiAround.stated,
			schema: ownSchema(shown.written.schema, parsed.read.schema),
			schemaFiles: shown.written.schemaFrom.files,
			language,
			names: {
				data: shown.dataName ?? 'data.json',
				aui: shown.auiName,
				schema: shown.written.schemaFrom.path
			},
			comments: parsed.comments,
			fileOptions: shown.documentOptions
		})
	);
	/** Tells what isn't applied of the schema the data goes by. */
	const schemaLeft = $derived(
		schemaLeftOut(
			{
				name: shown.dataName,
				text: shown.text,
				// Files compared are checked against no schema.
				...(!shown.auiAround.compared && {
					auiText: shown.auiNow,
					folderAuiText: shown.auiAround.folderAui?.[0]?.text
				})
			},
			{
				schema: shown.written.schema,
				schemaPath: shown.written.schemaFrom.path,
				schemaFiles: shown.written.schemaFrom.files
			}
		)
	);
	/** Lists what the files beside the data say wrong; the aui file's own errors show apart. */
	const sidecarProblems = $derived([
		...shown.comparedProblems,
		...fromSidecars.problems
	]);
	const shownOptions = $derived(fromSidecars.auiOptions);
	const underOptions = $derived(fromSidecars.schemaOptions);
	/** Holds the options the reader's choices are laid over, for reading the text by them (readingOptions). */
	const choicesBase = $derived({
		auiOptions: shownOptions,
		schemaOptions: underOptions
	});
	const cells = $derived(
		cellChoices(parsed.read, choicesBase, viewEdits.choices)
	);
	/** Holds how the preview shows the document, and so how an export of it shows it too. */
	const settings: ViewerSettings = $derived({
		auiOptions: shownOptions,
		ownKeys: ownKeys(fromSidecars.sources),
		ownOptions: fromSidecars.ownOptions,
		// An exported comparison says what its rules leave out, as the app does.
		rulesFrom,
		schemaOptions: underOptions,
		schema: ownSchema(shown.written.schema, parsed.read.schema),
		schemaFiles: shown.written.schemaFrom.files,
		format,
		paging: display.paging,
		theme: display.themeCss,
		css: shown.appliedCss,
		language,
		colorScheme: colorScheme === 'system' ? undefined : colorScheme,
		fonts,
		licensee: license.licensee
	});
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
							schema: shown.schemaErrors
						},
						format.locale,
						parsed.reading
					)
				}
	);
	/** Says what the value at an offset of the data's text reads as, while the text is the one read. */
	const explainData = (offset: number) =>
		parsed.readFrom === shown.text
			? explainAt(
					shown.text,
					parsed.format,
					parsed.value,
					{ under: underOptions, over: shownOptions },
					format,
					offset,
					parsed.reading
				)
			: null;
	/** Offers the data's keys and values in the aui file's tab, its field names in the CSS tab. */
	const dataShape = shapeOf(() => (parsed.hasValue ? parsed.value : undefined));
	const suggestKeys = keySuggester(dataShape);
	const suggestCss = cssSuggester(() => fieldNamesOf(parsed.value));

	/** Holds the data's file name, for what only a name says (markdown) and for naming a copy. */
	/** Holds the file read from its bytes whose text was typed over: what shows is that text, as JSON. */
	const editedFrom = $derived(
		parsed.read.fromBytes ? undefined : shown.fromBytes?.file?.name
	);
	const exportName = $derived.by(() => {
		const name =
			shown.dataName
			?? `${shown.docName}.${parsed.log ? 'log' : parsed.format}`;
		return editedFrom ? `${dataStem(name)}.json` : name;
	});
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
	/** Reads a file beside the document: one opened with it, one in its folder, or an example's. */
	const readBeside = async (path: string) =>
		shown.opened.find((f) => f.name === path)?.file
		?? (await ws.fileBeside(path))
		?? (await exampleFile(shown.besideExample, path));
	const openedAlone = $derived(
		ws.openedAlone(shown.remembered) && !shown.besideExample
	);
	/** Holds which masks hide nothing, as the preview says them, and the document it says them of. */
	let maskNotes = $state.raw<{ of?: typeof shown; notes: readonly string[] }>({
		notes: []
	});
	/** Says the data shows from its text, not from the file's bytes. */
	const readAsText = $derived(!parsed.read.fromBytes && !editedFrom);
	/** Gives the one file open or dropped as last read or written; not state, so asked as an export starts. */
	const textRead = () => (ws.current ? ws.fileRead : shown.openedData);
	/** Exports what shows, as it is when an export starts. */
	const exporting = new Exporting(
		ws,
		() => ({
			work: {
				name: exportName,
				// A file opened from its bytes shows no text: its JSON is written when an export asks.
				get text() {
					return shown.text === '' && shown.fromBytes && shown.openedData
						? shown.openedData.decoded.text
						: shown.text;
				},
				value: parsed.value,
				auiOptions: exportOptions,
				auiText: shown.auiNow,
				css: shown.written.css,
				schema: shown.written.schema,
				schemaFiles: shown.written.schemaFrom.files,
				folderAui: shown.auiAround.folderAui
			},
			auiName: shown.auiName,
			original: parsed.read.fromBytes ? shown.fromBytes?.file : undefined,
			textFile: readAsText ? textRead() : undefined,
			editedFrom,
			maskNotes: maskNotes.of === shown ? maskNotes.notes : [],
			title: pageTitle(exportOptions, shown.docName),
			printedName: shown.printedName,
			settings: {
				...settings,
				auiOptions: exportOptions,
				fonts: display.exportFonts
			},
			format: parsed.format,
			read: {
				// Not of a document typed over one read from bytes.
				...(!parsed.read.fromBytes && { decoded: textRead()?.decoded }),
				misnamed: textRead()?.misnamed,
				...(parsed.read.fromBytes && { leftOut: textRead()?.leftOut }),
				...toldBy(parsed, exportOptions),
				headerStated: exportOptions.$?.header !== undefined,
				schema: schemaLeft
			},
			// A file read from its bytes that they don't read as shows a document saying so.
			error:
				parsed.error ?? (parsed.read.fromBytes ? textRead()?.error : undefined),
			part: shown.partOf?.part,
			readWhole: () => inBackground(od.readWhole()),
			underOptions,
			comparison: shown.comparison,
			folder: async () => ({
				files: [
					...new Set([
						...(await ws.everyFileBeside()),
						...shown.opened.map((f) => f.name),
						...Object.keys(shown.besideExample?.beside ?? {})
					])
				],
				read: async (path) => {
					let blob: Blob | undefined = await readBeside(path);
					// A text file opened together has its bytes here, in no folder to read it from.
					const own = !blob && shown.opened.find((f) => f.name === path);
					if (own) blob = new Blob([own.bytes as Uint8Array<ArrayBuffer>]);
					return blob && new Uint8Array(await blob.arrayBuffer());
				}
			})
		}),
		(schema) => {
			shown.written.schema = schema;
			shown.written.schemaFrom = { files: {} };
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
	/** A splitter is being dragged: no text gets selected meanwhile. */
	let dragging = $state(false);
	let mainEl: HTMLElement;
	/** Lists where F6 steps, in the order they show: each pane shown, then the status bar's search. */
	function places(): HTMLElement[] {
		const shownSlots = [
			...mainEl.querySelectorAll<HTMLElement>(
				':scope > .slot-1, :scope > .slot-3'
			)
		]
			.filter((p) => p.getClientRects().length > 0)
			.sort(
				(a, b) =>
					Number(b.classList.contains('slot-1'))
					- Number(a.classList.contains('slot-1'))
			);
		const find = findInput?.closest<HTMLElement>('.au-status-find');
		return findable && find && findInput?.getClientRects().length
			? [...shownSlots, find]
			: shownSlots;
	}
	/** Holds the folder Files showed before the one on show, to tell a step up from it. */
	let shownBefore: ShownFolder | undefined;
	// A folder opened from the keyboard takes the keyboard with it: the link pressed went with the
	// listing it was in. Going up, it lands on the folder come from.
	$effect(() => {
		const now = folders.onShow;
		const before = shownBefore;
		shownBefore = now;
		if (!now) return;
		untrack(() => {
			const pane = mainEl?.querySelector<HTMLElement>(':scope > .files-pane');
			if (pane)
				inBackground(
					refocusAfterRedraw(pane, folders.nameLeftGoingUp(before, now))
				);
		});
	});
	$effect(() => {
		const remember = (e: FocusEvent) => rememberFocus(places(), e.target);
		document.addEventListener('focusin', remember);
		const stopWatching = watchInput();
		return () => {
			document.removeEventListener('focusin', remember);
			stopWatching();
		};
	});
	/** Gives where the pointer is in the main area, in % of its width or height. */
	const share = (e: PointerEvent, across: boolean) => {
		const r = mainEl.getBoundingClientRect();
		return across
			? ((e.clientY - r.top) / r.height) * 100
			: ((e.clientX - r.left) / r.width) * 100;
	};

	const TABS: { id: Tab; label: PlainKey }[] = [
		{ id: 'data', label: 'app.data' },
		{ id: 'aui', label: 'common.aui' },
		{ id: 'css', label: 'app.tabCss' },
		{ id: 'schema', label: 'common.schema' }
	];
	/** Tells whether the Schema tab's text reads as JSON: only then is it written beside the data. */
	const schemaParses = $derived(fitsBeside('schema', shown.written.schema));
	/** Names the tab's file beside the data. */
	const sidecarOf = (tab: Exclude<Tab, 'data'>): Sidecar => tab;
	/** Counts how many options apply; nothing when there are none. */
	function optionCount(of: object | undefined) {
		const n = of ? Object.keys(of).length : 0;
		return n ? String(n) : undefined;
	}
	const tabBadge = $derived<Record<Tab, string | undefined>>({
		data: parsed.error ? '!' : undefined,
		aui: shown.auiRead.errors.length ? '!' : optionCount(shown.auiRead.file),
		css: shown.appliedCss.trim() ? '•' : undefined,
		schema: schemaBadge()
	});
	/** Marks the Schema tab: `!` where its text isn't JSON, `•` where it holds a schema. */
	function schemaBadge() {
		if (!schemaParses) return '!';
		return shown.written.schema.trim() ? '•' : undefined;
	}
</script>

<svelte:head>
	<title>
		{onDisk.dirty ? '• ' : ''}{pageName ? `${pageName} · ` : ''}Arbitrary UI
	</title>
</svelte:head>

{#snippet nothingInFile(cls?: string)}
	<p class={['empty', cls]}>
		<span>{t('files.empty')}</span>
		{#if !area.shown.includes('editor')}
			<button
				class="link"
				onclick={writeInEmpty}
			>
				{t('app.openEditor')}
			</button>
		{/if}
	</p>
{/snippet}

{#snippet nothingShown(cls?: string)}
	{#if emptyFile}
		{@render nothingInFile(cls)}
	{:else}
		<p class={['empty', cls]}>{t('app.empty')}</p>
	{/if}
{/snippet}

{#snippet editorPane(pane: Editors, cls: string)}
	{const tabName = (tb: (typeof TABS)[number]) =>
		tb.id === 'aui' ? shown.auiName : t(tb.label)}
	<!-- Names an editor by its tab and the file, as the tab alone doesn't say whose data it is. -->
	{const editorName = (id: Tab) =>
		[tabName(TABS.find((tb) => tb.id === id)!), id !== 'aui' && shown.shownName]
			.filter(Boolean)
			.join(' · ')}
	<section
		class="pane screen-only {cls}"
		aria-label={t('app.editors')}
		data-slot={SLOT.indexOf(cls) < 0 ? undefined : SLOT.indexOf(cls)}
	>
		<EditorTabs
			tabs={TABS.filter((tb) => !(madeFromFiles && tb.id === 'data')).map(
				(tb) => ({
					id: tb.id,
					label: tabName(tb),
					...(tb.id === 'aui' && { title: t('app.auiTabTitle') }),
					badge: tabBadge[tb.id]
				})
			)}
			bind:value={() => tabOf(pane), (v) => (pane.tab = v)}
		>
			{#snippet actions()}
				{const tab = $derived(tabOf(pane))}
				{#if ws.current && tab !== 'data' && onDisk.needsPick[sidecarOf(tab)]}
					<button
						class="file-action small-label"
						{@attach tooltip(() =>
							shownInFolder
								? t('app.saveInFolderTitle', { kind: tab })
								: t('app.saveBesideTitle', { kind: tab })
						)}
						onclick={startInBackground(async () => {
							const kind = sidecarOf(tab);
							await onDisk.pickBeside(kind, shown.written[kind]);
						})}
					>
						{t('app.saveBeside')}
					</button>
				{/if}
				{#if ws.current}
					<button
						class="file-action small-label"
						disabled={!onDisk.dirty}
						{@attach tooltip(() =>
							onDisk.dirty ? t('app.saveTitle') : t('app.savedTitle')
						)}
						onclick={startInBackground(() => onDisk.save())}
					>
						{onDisk.dirty ? t('common.save') : t('app.saved')}
					</button>
				{/if}
				{#if tab === 'aui'}
					<button
						class="icon-button reference"
						aria-pressed={optionReference}
						{@attach tooltip(() => t('app.optionReferenceTitle'))}
						onclick={() => (optionReference = !optionReference)}
					>
						{t('app.optionReference')}
					</button>
				{/if}
				<!-- Empty, the tab offers the same in its own middle. -->
				{#if tab === 'schema' && shown.written.schema.trim()}
					<button
						class="file-action small-label"
						disabled={!exporting.canSchema}
						onclick={startInBackground(makeSchema)}
					>
						{t('app.makeSchema')}
					</button>
				{/if}
				<!-- The editor formats JSON only. -->
				{#if tab !== 'css' && !(tab === 'data' && (parsed.format !== 'json' || codeFile))}
					<button
						onclick={() => pane.of[tab]?.format()}
						class="icon-button format"
						{@attach tooltip(() => t('app.formatTitle'))}
					>
						{t('app.format')}
					</button>
				{/if}
				{@render panelControls('editor')}
			{/snippet}
			{#snippet panel(id)}
				{#if id === 'data'}
					<CodeEditor
						bind:this={pane.of.data}
						share="data"
						bind:value={shown.text}
						label={editorName('data')}
						opened={shown}
						{dark}
						measureKey="{display.theme} {fonts}"
						language={dataLanguage}
						marks={dataMarks}
						explain={explainData}
						onreveal={showInPreview}
						oncursor={(offset) =>
							(shown.cursorPath = pathAt(
								shown.text,
								offset,
								parsed.format,
								parsed.reading
							))}
					/>
				{:else if id === 'aui'}
					<AuiPane
						bind:text={shown.written.aui}
						label={editorName('aui')}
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
						bind:value={shown.written.css}
						label={editorName('css')}
						{dark}
						measureKey="{display.theme} {fonts}"
						language="css"
						suggest={suggestCss}
					/>
					{#if !shown.written.css.trim()}
						<EditorIntro
							title={t('app.cssIntroTitle')}
							about={t('app.cssIntro')}
							starters={cssStarters(dataShape())}
							onpick={(picked) => {
								shown.written.css = picked;
								pane.of.css?.select(picked.length, picked.length);
							}}
						/>
					{/if}
				{:else if id === 'schema'}
					<div class="schema">
						<CodeEditor
							bind:this={pane.of.schema}
							share="schema"
							bind:value={shown.written.schema}
							label={editorName('schema')}
							{dark}
							measureKey="{display.theme} {fonts}"
							language="json"
						/>
						{#if !shown.written.schema.trim()}
							<div class="schema-empty">
								<p>{t('app.schemaEmpty')}</p>
								<button
									class="tool-button"
									disabled={!exporting.canSchema}
									onclick={startInBackground(makeSchema)}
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

<!-- A panel's buttons, where `kind` is the panel that shows: at the end of the editor's tabs, or on a strip of their own. -->
{#snippet panelControls(kind: PanelKind)}
	{#if area.panel === kind}
		<PanelControls {...controlsOf(kind)} />
	{/if}
{/snippet}
{#snippet panelStrip(kind: PanelKind)}
	{#if area.panel === kind}
		<PanelStrip
			{...controlsOf(kind)}
			tools={kind === 'files' && folderToolsAbove ? folderTools : undefined}
		/>
	{/if}
{/snippet}
<!-- How the folder shows and New file, on the Files panel's strip rather than its table's toolbar. -->
{#snippet folderTools()}
	<FolderTools {folders} />
{/snippet}

{#snippet reopenBar()}
	{#if reopenOffer}
		<ReopenBar
			name={reopenOffer.name}
			onreopen={startInBackground(takeReopenOffer)}
			ondismiss={() => (reopenOffer = undefined)}
		/>
	{/if}
{/snippet}

{#snippet skippedFiles()}
	{#if shown.skippedFiles.length}
		<SkippedFiles
			files={shown.skippedFiles}
			ondismiss={() => (shown.skippedFiles = [])}
		/>
	{/if}
{/snippet}

{#snippet previewPane(first: boolean, cls: string)}
	<section
		class="pane {cls}"
		aria-label={t('app.preview')}
		data-slot={first ? area.shown.indexOf('preview') : 1}
	>
		{#if first}
			{@render panelStrip('preview')}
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
				{format}
				auiOptions={settings.auiOptions}
				hideError={restoring}
				onrevealrow={(path, from) =>
					selectPathInEditor(path, from, parsed.log ? 'log' : 'csv')}
				onrevealpath={(path, from) =>
					selectPathInEditor(path, from, parsed.format)}
				tokens={shown.tokens}
				{schemaLeft}
				part={shown.partOf?.part}
				leftOut={textRead()?.leftOut}
				onreadall={() => inBackground(od.readWhole())}
				{cells}
				edits={viewEdits}
				{saveView}
				auiFiles={auiFilesShown}
				inMenu
			>
				{#snippet notices()}
					<!-- On Home in Files where it shows; over the document where Files doesn't. -->
					{#if !filesShown}
						{@render reopenBar()}
					{/if}
					{#if od.waiting}
						<CompareWait
							onpaste={startInBackground(paste)}
							onpick={startInBackground(pickFiles)}
							oncancel={() => od.cancelCompare()}
						/>
					{/if}
					{#if shown.sides}
						<ComparedBar
							sides={shown.sides}
							onrename={(side) => inBackground(renameSide(side))}
							onopen={(side) => inBackground(openSide(side))}
						/>
					{/if}
					{#if od.before}
						<CompareOffer
							was={od.before}
							ontake={startInBackground(() => od.takeBefore())}
							ondismiss={() => od.dismissBefore()}
						/>
					{/if}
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
							namesBeside={sidecarNames(shown.dataName ?? '')}
							onsettle={(kind, keep) =>
								inBackground(od.settleBeside(kind, keep))}
						/>
					{/if}
					{#if shown.guessed.length}
						<EncodingNotice
							files={shown.guessed}
							saving={!!ws.current}
							onpick={(name, encoding) =>
								inBackground(od.readAs(name, encoding))}
						/>
					{/if}
					{#if onDisk.escaped && ws.current}
						<Banner tone="note">
							{t('encoding.escaped', {
								...onDisk.escaped,
								more: onDisk.escaped.count - 1,
								n: formatCount(onDisk.escaped.count - 1, format.locale)
							})}
							{#snippet actions()}
								<button onclick={() => (onDisk.escaped = undefined)}>
									{t('app.dismiss')}
								</button>
							{/snippet}
						</Banner>
					{/if}
					{#if skippedIn === 'preview'}
						{@render skippedFiles()}
					{/if}
					{#if exporting.schemaMade && exporting.schemaMade.of === exportName}
						<SchemaMadeBar
							made={exporting.schemaMade}
							locale={format.locale}
							onreveal={selectPathInEditor}
							ondismiss={() => (exporting.schemaMade = undefined)}
						/>
					{/if}
					{#if shown.exampleChanged}
						<ExampleChangedBar onreset={() => od.resetExample()} />
					{/if}
					<SidecarProblems
						file={shown.auiName}
						auiErrors={shown.auiRead.errors}
						problems={sidecarProblems}
					/>
				{/snippet}
			</DocumentBars>
		{/if}
		<!-- A size container, so a table can fill the pane's height (cqh) and scroll inside it. -->
		<DocumentBody
			read={parsed.read}
			text={shown.text}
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
				name={shown.shownName}
				maximizable={false}
				onviewedits={viewEdits.take}
				onschemaerrors={(e) => (shown.schemaErrors = e)}
				onsearchable={(s) => (shown.searchable = { of: parsed.value, ...s })}
				duplicates={parsed.duplicates}
				openLink={(href) => openHere(href)}
				atHeading={shown.linkedHeading}
				auiOptions={settings.auiOptions}
				choices={viewEdits.choices}
				{cells}
				{rulesFrom}
				ownKeys={settings.ownKeys}
				ownOptions={settings.ownOptions}
				onmasknotes={(notes) => (maskNotes = { of: shown, notes })}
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
				edit={canEdit && editing ? valueEdits : undefined}
				canEdit={canEdit ? valueEdits : undefined}
				notEditable={editing ? notEditable : undefined}
				markPaths
				log={isLog(parsed.format)}
				tables={parsed.tables}
				ownSearch={false}
				{find}
				{webMedia}
				imageAnswers={shown.written.imageAnswers}
				localFile={readBeside}
				{openedAlone}
				filesBeside={() => ws.filesBeside()}
				class="preview-fill fills"
			/>
			{#snippet empty()}
				<!-- A reader who skips a slow restore gets the hint after all. -->
				{#if emptyFile}
					{@render nothingInFile()}
				{:else if !awaiting || !restoring}
					<p class="empty">{t('app.empty')}</p>
				{/if}
			{/snippet}
		</DocumentBody>
	</section>
{/snippet}

<svelte:window
	onkeydown={(e) => {
		// F6 and Esc are among an input method's own keys while it composes a word.
		if (composing(e)) return;
		// Ctrl+Z and Ctrl+Y outside a field: a value changed in the preview, taken back or made again.
		if (valueEdits.key(e)) return;
		// Alt+R: the splitter, whose arrows size the panes or dock one at a side. By the key's place,
		// so it holds on every keyboard layout.
		const held = heldModifier(e);
		if (held === 'alt' && e.code === 'KeyR' && focusSplitter()) {
			e.preventDefault();
			return;
		}
		// Alt+1–4: the rail's panels, by the digit's place too. On a Mac, ⌥ and a digit type a
		// character, so a field keeps it there.
		const digit = /^Digit([1-4])$/.exec(e.code);
		if (held === 'alt' && digit && !(onMac() && typingIn(e))) {
			const kind = PANEL_KINDS[Number(digit[1]) - 1];
			if (!madeFromFiles && railKinds.includes(kind)) {
				e.preventDefault();
				inBackground(togglePanelByKey(kind));
			}
			return;
		}
		// F6, Shift+F6: the next or previous pane, then the status bar's search, as desktop apps step.
		if (
			e.key === 'F6'
			&& !e.altKey
			&& !e.ctrlKey
			&& !e.metaKey
			&& stepPlaces(places(), e.shiftKey)
		) {
			e.preventDefault();
			return;
		}
		// ?: the list of keys, starting with the place the keyboard is in. Not while typing.
		if (
			e.key === '?'
			&& !e.ctrlKey
			&& !e.metaKey
			&& !e.altKey
			&& !typingIn(e)
			&& !keysHere
		) {
			e.preventDefault();
			keysHere = appPlaceOf(document.activeElement);
			return;
		}
		// Esc stops waiting for the other side of a comparison, once no menu or dialog is open.
		if (
			e.key === 'Escape'
			&& held === 'none'
			&& od.waiting
			&& !e.defaultPrevented
			&& !typingIn(e)
			&& !anyMaximized()
			&& !document.querySelector('dialog, [role=menu]')
		) {
			e.preventDefault();
			od.cancelCompare();
			return;
		}
		// Esc shows the rest again, once nothing it would close first is open: a menu, a field being
		// typed in, a table or code block over the window.
		if (
			e.key === 'Escape'
			&& held === 'none'
			&& area.filled
			&& !e.defaultPrevented
			&& !typingIn(e)
			&& !anyMaximized()
		) {
			e.preventDefault();
			area.fill();
			return;
		}
		if (held !== 'mod') return;
		const key = e.key.toLowerCase();
		// Ctrl+S saves the file open; text no file holds (pasted, an example) as a new one. Never the
		// browser's own Save, which would save the app's page.
		if (key === 's') {
			e.preventDefault();
			inBackground(saveShown());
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
	onstorage={(e) => {
		// Another tab of the app turned Edit on or off: one reader, one mode.
		if (e.key === EDITING_KEY) inBackground(editMode.reload());
	}}
	onbeforeunload={(e) => {
		// Unsaved changes to a file or to what goes beside it, or text in an open field: the browser asks before the tab
		// closes or reloads.
		if (onDisk.dirty || od.unsavedBeside || typedUnwritten())
			e.preventDefault();
	}}
/>

<!-- Dropping files anywhere opens them; several at once are combined for comparison. -->
<FileDropTarget
	label={t(od.waiting ? 'app.dropToCompare' : 'app.dropFiles')}
	ondrop={(data) => inBackground(openDropped(takeDrop(data, supported())))}
/>
<div class="app">
	<FreezeReport />
	<!-- The dev server is the maintainer's own copy: no license notice there. -->
	{#if !import.meta.env.DEV}
		<LicenseNotice {license} />
	{/if}
	{#if changesSince}
		<ChangelogDialog
			entries={changelog.entries}
			since={changesSince.since}
			onclose={() => (changesSince = undefined)}
		/>
	{/if}
	{#if keysHere}
		<KeysDialog
			groups={appKeys(canEdit)}
			here={keysHere}
			onclose={() => (keysHere = undefined)}
		/>
	{/if}
	<header
		class="header screen-only"
		hidden={area.filled}
	>
		<h1 class="title">
			<!-- The app's home page: the examples and everything opened, as big icons. -->
			<a
				id="home"
				href={resolve('/app')}
				class="home reach"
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
		{#if dataShown && shown.cursorPath?.length}
			<CursorPlace
				path={shown.cursorPath}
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
				if (input.files) inBackground(od.openFiles(input.files), input);
				input.value = '';
			}}
		/>
		<div class="tools">
			<!-- Values changed in the preview with the editor closed: its Save isn't in view, this is. -->
			<!-- On a phone it has its place from when Edit is on: taking it at the first change would move the
			     page from under the finger. -->
			{#if ws.current && (onDisk.dirty || (editing && canEdit)) && !area.shown.includes('editor')}
				<button
					class={[
						'form-control header-button reach save-shown',
						{ waits: !onDisk.dirty }
					]}
					{@attach tooltip(() => t('app.saveTitle'))}
					onclick={startInBackground(() => onDisk.save())}
				>
					{t('common.save')}
				</button>
			{/if}
			{#if wide && documentOpen && parsed.hasValue}
				<button
					class={[
						'form-control header-button reach compare-with',
						{ off: !comparable }
					]}
					aria-label={t('app.compareWith')}
					aria-disabled={!comparable}
					{@attach tooltip(() =>
						t(comparable ? 'app.compareWithTitle' : 'app.compareWithBusy')
					)}
					onclick={startCompare}
				>
					<IconGitCompare aria-hidden="true" />
				</button>
			{/if}
			{#if documentOpen && parsed.hasValue && area.view.page === 'preview'}
				<EditToggle
					mode={editMode}
					blocked={notEditable}
					onedit={sayIfRefused}
					class="form-control header-button reach"
				/>
			{/if}
			{#if parsed.hasValue && (viewStatus.save || viewStatus.auiFiles.length)}
				<ViewMenu
					status={viewStatus}
					first={wide
						? []
						: [
								{
									label: t('app.compareWith'),
									disabled: !comparable,
									onclick: startCompare
								}
							]}
					locale={format.locale}
					class="form-control header-button reach"
				/>
			{/if}
			<ExportMenu
				store={pageStorage}
				can={{
					...exporting.choices.can,
					schema: exporting.canSchema
				}}
				hints={exporting.choices.hints}
				disabled={(!parsed.hasValue && !parsed.error) || exporting.busy}
				onexport={(as) => {
					readNow();
					exporting.run(as);
				}}
			/>
			<!-- A document made from files shows only as a preview; nothing open, there is no page to switch. -->
			<PageSwitch
				page={area.documentPage}
				onpick={(page) => area.pick(page)}
				hidden={madeFromFiles || !documentOpen}
			/>
		</div>
	</header>

	<div class={['body', { dragging }]}>
		{#if !area.filled && !madeFromFiles}
			<PanelRail
				kinds={railKinds}
				open={railOpen}
				ontoggle={(kind) => area.toggle(kind)}
				onkeys={() => (keysHere = appPlaceOf(document.activeElement))}
				settingsOpen={folders.settingsOpen}
				onsettings={() =>
					folders.settingsOpen ? folders.showHome() : folders.showSettings()}
			/>
		{/if}
		{#if skippedIn === 'top'}
			{@render skippedFiles()}
		{/if}
		{#if folders.settingsOpen}
			<SettingsPage
				{display}
				addedLanguages={Object.keys(ws.catalogs)}
				{license}
				whatsNew={changelog}
				{closeDocument}
			/>
		{/if}
		<main
			bind:this={mainEl}
			style:--split="{area.split}%"
			style:--rows="{area.rows}%"
			class={[
				`main ${area.layout}`,
				{ 'under-settings': folders.settingsOpen }
			]}
			onpointerdowncapture={notePane}
			onfocusincapture={notePane}
		>
			<!-- Hidden, not removed, when not shown: each editor keeps its undo history; order puts each in its pane. -->
			{@render editorPane(
				editors,
				SLOT[area.shown.indexOf('editor')] ?? 'unshown'
			)}
			{#if twoEditors}
				{@render editorPane(editors2, SLOT[1])}
			{/if}
			{#if area.layout !== 'one'}
				{const across = $derived(area.layout === 'stacked')}
				<Splitter
					bind:value={area.line}
					bind:dragging
					{across}
					min={MIN_SPLIT}
					max={100 - MIN_SPLIT}
					reset={across ? DEFAULT_ROWS : DEFAULT_SPLIT}
					step={2}
					at={(e) => share(e, across)}
					label={t(across ? 'app.resizeRows' : 'app.resizeSplit')}
					ondock={dock}
					title={t('app.resizeSplitTitle')}
					class="slot-2"
				/>
			{/if}

			{@render previewPane(
				true,
				`${SLOT[area.shown.indexOf('preview')] ?? 'unshown'} printed`
			)}
			{#if area.shown[0] === 'preview' && area.shown[1] === 'preview'}
				{@render previewPane(false, `${SLOT[1]} screen-only`)}
			{/if}
			{#each area.shown as pane, i (i)}
				{#if pane === 'files'}
					<section
						class="pane screen-only files-pane {SLOT[i]}"
						aria-label={t('common.files')}
						data-slot={i}
					>
						{@render panelStrip('files')}
						<FilesPane
							{folders}
							{settings}
							reveal={filesReveal}
							find={filesFind}
							ownPath={documentOpen && !folders.settingsOpen}
							onkeydown={upAFolder}
							openLink={(href) =>
								followLink(ws, href, openLinked, folders.onShow)}
							toolsAbove={folderToolsAbove}
							homeNotice={reopenOffer ? reopenBar : undefined}
							notice={skippedIn === 'files' ? skippedFiles : undefined}
						/>
					</section>
				{:else if pane === 'outline'}
					<!-- Listens for clicks on the controls inside, which take the keyboard themselves. -->
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
					<section
						class={[`pane screen-only ${SLOT[i]}`, { faded: parsed.error }]}
						aria-label={t('app.paneOutline')}
						bind:this={outlinePane}
						data-slot={i}
						onclickcapture={startInBackground(showInEditor)}
					>
						{@render panelStrip('outline')}
						{#if parsed.hasValue}
							<Outline
								value={parsed.value}
								{reveal}
								spellings={parsed.spellings}
								markPaths
								{find}
								locale={format.locale}
								ongo={(path) => goToHeading(path, outlinePane)}
								onshowonly={showOnlyPart}
							/>
						{:else}
							{@render nothingShown()}
						{/if}
					</section>
				{:else if pane === 'structure'}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
					<section
						class={[`pane screen-only ${SLOT[i]}`, { faded: parsed.error }]}
						aria-label={t('common.structure')}
						data-slot={i}
						onclickcapture={startInBackground(showInEditor)}
					>
						{#if parsed.hasValue && parsed.value instanceof MarkdownDoc}
							<MarkdownStructure
								bind:this={linkedView}
								doc={parsed.value}
								name={shown.shownName}
								{settings}
								{find}
								onsearchable={(s) => (listed = { of: parsed.value, ...s })}
								linkPlaces={(hrefs) =>
									linkPlaces(ws, shown.besideExample?.beside, hrefs)}
								localFile={readBeside}
								{openedAlone}
								openLink={openFromStructure}
								onjump={jumpFromStructure}
							/>
						{:else if parsed.hasValue}
							<DocumentStructure
								value={parsed.value}
								{find}
								locale={format.locale}
								reveal={structureReveal}
								markPaths
								schema={settings.schema}
								schemaFiles={shown.written.schemaFrom.files}
								onshowonly={showOnlyPart}
							/>
						{:else}
							{@render nothingShown('padded')}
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
		filled={area.filled}
		onfill={() => area.fill()}
		licensee={license.licensee}
		onlicense={() => folders.showSettings()}
	/>
	<!-- Asks before files or folders are deleted: one question at a time, above everything. -->
	<AskDialog />
	<ExportFilesDialog asker={exporting.asker} />
	<NameDialog />
	<PasteDialog />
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
				/* The list of matches opening moves the panes up. Scroll anchoring would keep what moved in place
				   and, as the page can't scroll, move what a phone's keyboard leaves showing instead, taking the
				   search field off the screen. No spec sees that, only a phone: a spec's page is in a frame, whose
				   anchoring can't move the visual viewport. */
				overflow-anchor: none;
			}
		}
		.app {
			/* The rail's width, which the status bar's first button stands under. */
			--rail-width: 2.75rem;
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
			/* Room above and below the buttons for their 44px targets. */
			@media (pointer: coarse) {
				padding-block: 0.625rem;
			}
			/* The logo alone leads the bar: its reach ends at the screen's edge, not past it. */
			@media (pointer: coarse) and (width < 40rem) {
				padding-inline-start: 0.75rem;
			}
		}
		.header :global(.header-icon) {
			width: 0.875rem;
			height: 0.875rem;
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
		.save-shown.waits {
			visibility: hidden;
			@media (width >= 40rem) {
				display: none;
			}
		}
		.compare-with.off :global(svg) {
			opacity: 0.45;
		}
		/* Icons as wide as the header's others: Compare with…, and Edit, lit while editing is on. */
		.compare-with,
		.tools :global(.edit-values) {
			display: inline-flex;
			align-items: center;
			:global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		/* Under a finger: 44px high to the touch. Their groups are joined and the bar has no room to
		   part them, so none reaches sideways; a lone arrow is wider instead. */
		@media (pointer: coarse) {
			.tools :global(.header-button),
			.tools :global(.button-group > button) {
				--au-reach-x: 0px;
				min-width: 1.5rem;
			}
		}
		/* Export and its choices: in medium weight. */
		.tools :global(.header-button) {
			font-weight: var(--weight-medium);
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
			/* A phone: the rail is a bar along the bottom, the main area above it. */
			@media (width < 48rem) {
				flex-direction: column;
			}
			@media print {
				display: block;
			}
		}

		.main {
			display: grid;
			/* Tab and screen readers take the panes in the order they show (their slot), not as written:
			   the editors and the preview come first in the markup to stay mounted while hidden. */
			reading-flow: grid-order;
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
		/* A document that is one table and nothing else (a data file's rows, a folder in Files) runs
		   edge to edge, its frame dropped by the viewer (Preview's `fills`). The scroll box around it
		   drops its padding too. The table scrolls itself, filling the pane; the pane around it
		   doesn't, or two scrollbars would stand side by side. */
		.pane
			:global(
				.preview-scroll:has(
					> .preview-fill > .au-doc > .au-table-block:only-child
				)
			) {
			padding: 0;
			overflow: hidden;
		}
		.pane
			:global(
				.preview-scroll
					> .preview-fill:has(> .au-doc > .au-table-block:only-child)
			) {
			min-height: 100%;
			margin: 0;
			padding: 0;
		}
	}
</style>
