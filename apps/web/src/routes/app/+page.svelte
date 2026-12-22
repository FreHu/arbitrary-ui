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
	import SidecarProblems from './SidecarProblems.svelte';
	import ExportMenu from './ExportMenu.svelte';
	import ViewMenu from '@arbitrary-ui/viewer/render/ViewMenu.svelte';
	import {
		fillViewStatus,
		ViewStatus
	} from '@arbitrary-ui/viewer/document/view-status.svelte.ts';
	import PageSwitch from './PageSwitch.svelte';
	import PanelRail from './PanelRail.svelte';
	import PanelStrip from './PanelStrip.svelte';
	import PanelControls from './PanelControls.svelte';
	import { isOneOf } from '@arbitrary-ui/core/infer/guards';
	import {
		keepPlaces,
		lineFor,
		panelShare,
		PANEL_KINDS,
		panelView,
		panesOf,
		readPlaces,
		togglePanel,
		withPage,
		type Dock,
		type PanelKind,
		type PanelView
	} from './panel-layout.ts';
	import { exampleOptionsKey, OpenDocument } from './open-document.svelte.ts';
	import {
		forgetKeptText,
		keepText,
		keptSchema,
		loadKeptText,
		schemaToKeep,
		toKeep
	} from './kept-text.ts';
	import { BESIDE_FIELD, fitsBeside } from './shown-doc.svelte.ts';
	import { keepTabShows, tabShowed } from './tab-shows.ts';
	import { showOnly } from '@arbitrary-ui/viewer/document/show-only';
	import ReopenBar from './ReopenBar.svelte';
	import { whyClosed } from './folder-kinds';
	import { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
	import { ValueEdits } from '@arbitrary-ui/viewer/document/value-edits.svelte.ts';
	import EditToggle from '@arbitrary-ui/viewer/render/EditToggle.svelte';
	import { editsInPlace } from '@arbitrary-ui/core/infer/edit';
	import { renamedInAui } from '@arbitrary-ui/core/infer/aui-rename';
	import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
	import { type SaveView } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
	import {
		cellChoices,
		readingOptions
	} from '@arbitrary-ui/viewer/document/cell-choices';
	import DocumentBars from '@arbitrary-ui/viewer/document/DocumentBars.svelte';
	import DocumentBody from '@arbitrary-ui/viewer/document/DocumentBody.svelte';
	import { sourceAt } from '@arbitrary-ui/core/input/combined-source';
	import { visitStart } from './visit-start.ts';
	import { followExampleLink, followLink } from './follow-link.ts';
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
	import { typingIn } from '@arbitrary-ui/viewer/render/typing';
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
	import NameDialog from './NameDialog.svelte';
	import { askUtf8 } from './ask-utf8';
	import SchemaMadeBar from './SchemaMadeBar.svelte';
	import { examples, exampleGroups } from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	import {
		fieldNamesOf,
		parseAui,
		sameAui,
		cellReading,
		type Path
	} from '@arbitrary-ui/core/infer/aui';
	import {
		editAui,
		withAuiEdits,
		entryOffset,
		type AuiEdit
	} from '@arbitrary-ui/core/infer/aui-edit';
	import {
		resolvedLanguage,
		type PlainKey
	} from '@arbitrary-ui/core/i18n/index';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { baseName, extensionOf } from '@arbitrary-ui/core/input/file-name';
	import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
	import {
		auiFilesUsed,
		ownMasks,
		routedEdits,
		type AuiFileUsed,
		documentOptions
	} from '@arbitrary-ui/core/input/sidecar-options';
	import { FOLDER_AUI, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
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
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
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
	import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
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
	import { formatCount, formatList } from '@arbitrary-ui/core/i18n/intl';
	import { DocumentFind } from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
	import ExampleChangedBar from './ExampleChangedBar.svelte';
	import Banner from './Banner.svelte';
	import EncodingNotice from './EncodingNotice.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import {
		Workspace,
		isCurrent,
		type Current,
		pickedFolderAui,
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
		auiText: 'arbitrary-ui:aui',
		auiAround: 'arbitrary-ui:aui-around',
		css: 'arbitrary-ui:css',
		schema: 'arbitrary-ui:schema',
		tab2: 'arbitrary-ui:tab-2',
		example: 'arbitrary-ui:example',
		split: 'arbitrary-ui:split',
		tab: 'arbitrary-ui:tab',
		current: 'arbitrary-ui:current',
		optionReference: 'arbitrary-ui:option-reference'
	};

	/** Holds what the address names: the file to open and the layout to show it in (see address.ts). */
	const address = readAddress(location.search);
	/** Holds the reader's own text the last visit kept (kept-text.ts); a remembered file's never is. */
	const kept = loadKeptText();
	/** Says what the visit opens first: what the address links to, else what showed last. */
	const start = visitStart(
		address,
		location.search,
		{
			text: kept?.text ?? null,
			exampleId: load(STORE.example),
			tabShowedHome: tabShowed() === 'home'
		},
		allExamples
	);
	/** Holds the example the document starts as: the one loaded, or the one the kept text came from. */
	const startExample =
		start.loadsExample || start.text !== null ? start.example : undefined;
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
	 * Docks the panel at a side, from the arrow keys across the splitter (the pane last worked in where
	 * nothing is a panel): one above the other become side by side, and the reverse, the panel `before`
	 * (left, or on top) or `after`. It stays the one moved, so Right, Down, Left, Up take it round the
	 * window, and keeps the dock it lands on. The new splitter keeps the keyboard. A narrow window has only one way.
	 */
	function dock(side: 'before' | 'after') {
		if (!wide) return;
		// The panel moves, never the page: the panel then keeps the dock it lands on.
		const panelAt = view.panel ? panes.indexOf(view.panel) : -1;
		if (panelAt === 0 || panelAt === 1) workedIn = panelAt;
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
	/** Holds the document shown, and opens another in its place: each way in is one call there. */
	const od = new OpenDocument(
		{ ws, examples: allExamples, parsed },
		{
			opened: () => {
				showDocumentPane();
				inFiles = false;
			},
			read: () => parse(shown.text),
			closed: () => {
				forgetKeptText();
				for (const key of [
					STORE.auiText,
					STORE.css,
					STORE.schema,
					STORE.auiAround
				])
					remove(key);
			},
			locale: () => format.locale,
			askUtf8: async (q) => {
				if (await askUtf8(q)) return true;
				// Back to the text, at the character that doesn't fit.
				inBackground(
					selectInEditor({ start: q.at, end: q.at + q.char.length })
				);
				return false;
			}
		},
		{
			text: start.text ?? '',
			// The files beside the text come back with it: a remembered file's come from beside it.
			auiText: (kept && load(STORE.auiText)) || '',
			css: (kept && load(STORE.css)) || '',
			...(kept && keptSchema(load(STORE.schema))),
			auiAround: kept ? loadJson(STORE.auiAround, isPlainObject, {}) : {},
			// An example names the document only where it shows: loaded, or the text kept from it. A home
			// visit with nothing kept loads none, and an empty preview named after one would mislead.
			exampleId: startExample?.id ?? '',
			// The last visit's text reads as it did: an example edited away as that example's file
			// (`welcome.md`), a file opened once as that file.
			editedFrom: (start.text !== null && kept?.name) || undefined,
			jumpedTo: address.at && { path: address.at, name: undefined },
			besideExample: startExample
		}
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
	 * Says a file is open and empty: there is nothing to show but its text, and nothing to do but write
	 * it. Not a markdown file: its preview takes the writing (Edit values, Add text here).
	 */
	const emptyFile = $derived(
		(!!ws.current || shown.opened.length > 0)
			&& !shown.fromBytes
			&& !shown.text.trim()
			&& readerKindOf(shown.dataName ?? '') !== 'markdown'
	);
	/**
	 * Picks the panes as arranged: the reader's; for a document made from files, whose text means
	 * nothing to edit, the preview in place of the document's other panes, Files kept; for an empty
	 * file, the editor. Neither is kept as the reader's layout.
	 */
	const arranged = $derived.by((): [Pane, Pane] => {
		// A phone shows one at a time: the page, where a link or a wider window left two.
		if (!wide && !panes.includes('none')) return [view.page, 'none'];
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
	/** Names each panel, on its strip and its × (Close Files). */
	const PANEL_LABEL: Record<PanelKind, PlainKey> = {
		files: 'common.files',
		editor: 'app.paneEditor',
		outline: 'app.paneOutline',
		preview: 'app.preview'
	};
	/** Reads the main area as the reader sees it: the page, the panel beside it and where it's docked. */
	const view = $derived(panelView(panes, stackedChoice));
	/** Holds each panel's dock and size, as the reader last left them. */
	const panelPlaces = $state(readPlaces());
	/** Remembers what the page showed last (the preview or the structure), for a phone's panel to give it back. */
	let lastPage = $state<'preview' | 'structure'>('preview');
	$effect(() => {
		if (view.page === 'preview' || view.page === 'structure')
			lastPage = view.page;
	});
	/**
	 * Names the panel that shows: beside the page; on a phone, in its place. Unset where the page
	 * shows alone.
	 */
	const panelShown = $derived.by((): PanelKind | undefined => {
		if (wide) return view.panel;
		const one = arranged.find((p) => p !== 'none');
		return one && one !== lastPage && isOneOf(PANEL_KINDS, one)
			? one
			: undefined;
	});
	/**
	 * Says the folder's own tools (how it shows, New file) sit on the Files panel's strip: where Files is
	 * a panel showing a folder. As the page (nothing open) it has no strip, and its table's toolbar keeps them.
	 */
	const folderToolsAbove = $derived.by(
		() =>
			panelShown === 'files'
			&& !!folders.onShow
			&& folders.onShow.id !== HOME_FOLDER
	);
	/** Offers the panels the rail toggles: the preview only beside the structure, where it isn't the page. */
	const railKinds = $derived(
		PANEL_KINDS.filter((k) => k !== 'preview' || view.page === 'structure')
	);
	/** Lights the rail's toggle for what shows: the panel, or Files where it is the page (nothing open). */
	const railOpen = $derived(
		panelShown ?? (view.page === 'files' ? 'files' : undefined)
	);

	/** Shows the main area as `v`: its panes and stacking, at the panel's own size. A phone shows one pane. */
	function showView(v: PanelView) {
		if (!wide) {
			panes = [v.panel ?? v.page, 'none'];
			return;
		}
		const out = panesOf(v);
		panes = out.panes;
		stackedChoice = out.stacked;
		if (!v.panel) return;
		const line = lineFor(v.dock, panelPlaces.sizes[v.panel]);
		if ('rows' in line) rows = line.rows;
		else split = line.split;
	}
	/** Shows or closes a panel from the rail, at its own dock. On a phone it takes the page's place, and gives it back. */
	function togglePanelKind(kind: PanelKind) {
		// Files with nothing open, or an empty file's text, is the page itself.
		if (kind === view.page) return;
		if (!wide) {
			panes = [panelShown === kind ? lastPage : kind, 'none'];
			return;
		}
		showView(togglePanel(view, kind, panelPlaces.docks[kind]));
	}
	/**
	 * Shows or closes a panel from its key (Alt+1–4), and gives it the keyboard: the panel it opened,
	 * or the page where it closed one.
	 */
	async function togglePanelByKey(kind: PanelKind) {
		const closing = panelShown === kind;
		togglePanelKind(kind);
		await tick();
		const i = shownPanes.indexOf(closing ? view.page : kind);
		const pane =
			i < 0 ? null : mainEl.querySelector<HTMLElement>(`:scope > .${SLOT[i]}`);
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
					if (view.page === 'structure') pickPage('preview');
				}
	);

	/** Shows the preview or the structure on the page. */
	function pickPage(page: 'preview' | 'structure') {
		if (!wide) panes = [page, 'none'];
		else showView(withPage(view, page));
	}
	/** Docks the panel below the page, or back beside it where it was. */
	function toggleDock() {
		const kind = view.panel;
		if (!kind) return;
		const dock: Dock = view.dock === 'bottom' ? 'left' : 'bottom';
		showView({ ...view, dock });
	}
	/** Closes the panel: the page fills the main area. On a phone the page comes back in its place. */
	function closePanel() {
		if (!wide) panes = [lastPage, 'none'];
		else showView({ ...view, panel: undefined });
	}
	// Each panel keeps where it was docked and how big, however it got there: the strip's button,
	// Alt+R's arrows, a drag of the line between.
	$effect(() => {
		const { panel, dock } = view;
		if (!wide || !panel || filled !== undefined) return;
		const size = Math.round(panelShare(dock, split, rows));
		untrack(() => {
			if (
				panelPlaces.docks[panel] === dock
				&& panelPlaces.sizes[panel] === size
			)
				return;
			panelPlaces.docks[panel] = dock;
			panelPlaces.sizes[panel] = size;
			keepPlaces($state.snapshot(panelPlaces));
		});
	});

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
	$effect(() => keepBeside(STORE.auiAround, JSON.stringify(shown.auiAround)));

	if (start.example && start.loadsExample)
		od.startExample(
			start.example,
			start.text !== null,
			() => !start.handedOff
		).then(
			// A first visit opens on Files alone: the example joins it, as one opened from there does.
			(shows) => shows && showDocumentPane(),
			sayExampleFailed
		);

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
		const at = await ws.saveNew(shown.text, name);
		if (at) await od.openFile(at);
	}

	/** Opens a file in the open document's folder from a link, at the heading it names. */
	async function openLinked(id: string, path: string, fragment?: string) {
		await od.openFile(
			{ id, path },
			{ linkedHeading: fragment ? { fragment } : undefined }
		);
	}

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
		const stop = receiveFromExtension(
			(h) => od.openText(h.text, h.name),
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
			od.openText(pasted);
		};
		document.addEventListener('paste', onPaste);
		// The home page shows at once; the opened folders join it as they list.
		if (start.home) folders.showHome();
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
					await reopenLast(lastFile);
				linkWait.wait(waiting);
				// Dev only: the files the address names with ?devfile=, over whatever came back.
				const dev = await devFiles(location.search);
				if (dev.length) await od.openFiles(dev);
			})().finally(() => (restoring = false))
		);
		return () => {
			stop();
			document.removeEventListener('paste', onPaste);
			clearTimeout(offerSkip);
		};
	});
	/**
	 * Holds the remembered file shown last, on a visit whose browser asks before the page reads it
	 * again: Home offers it, and the click asks and opens it. Ends when something else opens.
	 */
	let reopenOffer = $state.raw<{ at: Current; name: string; over: unknown }>();
	$effect(() => {
		if (reopenOffer && shown !== reopenOffer.over) reopenOffer = undefined;
	});

	/**
	 * Opens `at`, the remembered file shown last, where the browser still lets the page read it; offers
	 * it for a click where it asks first. One forgotten, deleted or moved since opens nothing, unsaid:
	 * Files shows it as gone.
	 */
	async function reopenLast(at: Current) {
		const o = ws.openedOf(at.id);
		if (o?.access === 'prompt')
			reopenOffer = {
				at,
				name: at.path ? baseName(at.path) : o.entry.name,
				over: shown
			};
		else if (o?.access === 'granted') await od.openFile(at).catch(() => false);
	}

	// The last file forgotten (or the folder it is in) is no longer offered, nor opened on a later visit.
	ws.onForgotten((id) => {
		if (loadJson(STORE.current, isCurrent, null)?.id !== id) return;
		reopenOffer = undefined;
		remove(STORE.current);
	});

	/** Asks the browser to read the offered file again, from the reader's click, and opens it. */
	async function takeReopenOffer() {
		const offer = reopenOffer;
		if (!offer) return;
		const view = await ws.reconnect(offer.at.id);
		const why = view && whyClosed(view);
		if (why) {
			toast(why, undefined, { tone: 'warn' });
			return;
		}
		if (await od.openFile(offer.at).catch(() => false)) reopenOffer = undefined;
	}

	/** Holds the document the visit started with: until another opens, the last file stays remembered. */
	const startedWith = od.shown;
	// Remembers the remembered file shown, for the next visit to open again; it stays until another
	// document opens in its place, or it is forgotten (closed).
	$effect(() => {
		if (ws.current) save(STORE.current, JSON.stringify(ws.current));
		else if (shown !== startedWith) remove(STORE.current);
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
		() =>
			JSON.stringify([ws.current ?? null, shown.exampleId, shown.opened.length])
	);

	/** Opens the example `id` names, once its files are loaded (OpenDocument.openExample). */
	async function pickExample(id: string) {
		const e = allExamples.find((x) => x.id === id);
		if (e) await od.openExample(e);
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
		if ('open' in opens) await od.openFile(opens.open);
		else if ('compare' in opens)
			await od.openRemembered(opens.compare, { rules: false });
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
			showFilesPane,
			showDocumentHere: () => (panes = documentInFilesPlace(panes)),
			// A file or example clicked again while it is the document shows it as it is: not read anew,
			// its edits kept, nothing in the top bar going away and coming back.
			openDoc: async (at) => {
				if (ws.current?.id === at.id && ws.current.path === at.path)
					showOpenDocument();
				else await od.openFile(at);
			},
			openExample: (id) => {
				if (id === shown.exampleId && parsed.hasValue)
					return Promise.resolve(showOpenDocument());
				return pickExample(id);
			},
			showFiles: (read, unreadable, folder, folderAui) =>
				void od.openRead(read, unreadable, folder, folderAui),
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
		if (pickedFolderAui(files)) return openOnce(files);
		const picked = await ws.addFiles(files);
		if (picked.length > 1) return od.openRemembered(picked);
		// One the page may not keep, or not open as kept, it reads once rather than show nothing.
		if (!picked[0] || !(await od.openFile(picked[0]))) await openOnce(files);
	}
	/** Reads files with a folder's `aui.json` among them once, as a drop of them opens: it applies as their folder's. */
	async function openOnce(handles: readonly FileSystemFileHandle[]) {
		await od.openFiles(await Promise.all(handles.map((h) => h.getFile())));
	}

	/**
	 * Shows what Back or Forward lands on: its place, then where you were in its panes when you jumped
	 * from it (`view`), else the value it was a jump to (`at`).
	 */
	async function showAddress(a: Address, view?: ViewState) {
		await showPlace(a);
		if (view?.comparison !== undefined) od.reopenComparison(view.comparison);
		shown.jumpedTo = a.at && { path: a.at, name: shown.shownName };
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
					versions: readCells.versions,
					lists: readCells.lists,
					header: readCells.header
				}
			},
			() => parse(shown.text)
		);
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
		if (!c?.sources || !c.inputs || c.text !== shown.text) return false;
		const hit = sourceAt({ sources: c.sources }, c.inputs, path);
		if (!hit) return false;
		const { path: filePath } = c.inputs[hit.index];
		const remembered = shown.compared.find((at) => ws.nameOf(at) === hit.name);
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
			else od.openRead([read!]);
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

	/** Finds the editor pane that shows the data: the second when it already does, else the first. */
	const dataEditors = () =>
		both
		&& panes[1] === 'editor'
		&& editors2.tab === 'data'
		&& editors.tab !== 'data'
			? editors2
			: editors;

	/** Selects `range` in the data editor, opening it beside the pane `from` sits in if it's hidden. */
	async function selectInEditor(range: TextRange, from?: Element) {
		panes = withJumpTarget(panes, 'editor', slotOf(from), !wide);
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
		panes = withJumpTarget(panes, 'editor', undefined, !wide);
		const pane = dataEditors();
		pane.tab = 'aui';
		await tick();
		const start =
			f.entry === undefined ? undefined : entryOffset(shown.auiText, f.entry);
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
		if (shownPanes.includes('preview') || !from) {
			if (from) jumped(path, from);
			revealPath(path);
		} else selectPathInEditor(path, from);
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
		jumps.jump(viewNow(), slot === undefined ? 'other' : panes[slot], opening);
		shown.jumpedTo = { path, name: shown.shownName };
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
		comparison: od.keepComparison(viewEdits.choices.list)
	});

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
	$effect(() => {
		// The find covers what the preview shows: a match outside the selected part couldn't be shown, and one a
		// mask covers would tell what it hides. Until the preview has a new document's, the last one's stays.
		const s = shown.searchable;
		if (!s || s.of !== parsed.value) return;
		untrack(() => find.setDocument(s.value, undefined, s.scope, s.masks));
	});
	$effect(() => {
		const c = find.current;
		if (c) untrack(() => revealPath(c.path, c.occurrence));
	});
	/** Says the Files pane shows: the folder being browsed. */
	const filesShown = $derived(arranged.includes('files'));
	/** Picks where the files that couldn't be read are named: over the document, else over Files, else over all. */
	const skippedIn = $derived.by(() => {
		if (folders.settingsOpen) return 'top';
		if (shownPanes.includes('preview')) return 'preview';
		return shownPanes.includes('files') ? 'files' : 'top';
	});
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
	/** Holds the place the keyboard was in when `?` opened the list of keys; unset while it's closed. */
	let keysHere = $state<string>();
	const findable = $derived(
		shownPanes.some(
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
		if (!panes.includes('outline'))
			panes = withJumpTarget(panes, 'preview', slotOf(from), !wide);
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
			if (shown.loadedText !== undefined && src !== shown.loadedText) {
				shown.editedFrom ??= shown.exampleFileName;
				shown.exampleId = '';
			}
			keepShown(src);
		}
	);

	/**
	 * Says a file the browser remembers is behind the document: open, or compared. It comes back from
	 * there, so nothing of it is kept in page storage, where forgetting the file wouldn't reach.
	 */
	const fromRemembered = $derived(!!ws.current || shown.compared.length > 0);
	/** Keeps `src`, the shown text, for the next visit with the name it reads as, or drops what was kept. */
	function keepShown(src: string) {
		const doc = shown;
		keepText(
			toKeep({
				text: src,
				aboutOpened: doc.aboutOpened,
				fromRemembered,
				name: doc.editedFrom ?? doc.openedData?.name
			})
		);
	}
	/** Keeps a file beside the text (its options, CSS) under `key`, as the text is kept: not a remembered file's. */
	function keepBeside(key: string, src: string) {
		if (fromRemembered) remove(key);
		else save(key, src);
	}
	// Kept again as what it is changes: a remembered file opened over the text, or a name given to it.
	$effect(() => {
		void [fromRemembered, shown.editedFrom, shown.openedData];
		untrack(() => keepShown(shown.text));
	});

	// What the text reads as depends on its file's name too (`.md` is markdown). The file a document
	// is read under can come after its text was read, with the same text, which the parse above never
	// reads again; an example edited away loses its name: a new name reads it again.
	$effect(() => {
		const name = shown.dataName;
		if (name === readOf.name) return;
		untrack(() => parse(shown.text));
	});

	/** Holds what the reader chose in the preview, and those choices as edits: the document's own, so another starts with none. */
	const viewEdits = $derived(shown.viewEdits);

	/** Says the reader turned Edit values on; it stays on from one document to the next. */
	let editing = $state(false);

	/** Turns Edit values on or off; turned on for a file the browser won't let the page save, says so then. */
	function setEditing(on: boolean) {
		editing = on;
		if (on) sayIfRefused();
	}

	/** Says so where the browser won't let the page save the open file. */
	function sayIfRefused() {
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

	/** Tells whether the preview may change the document's values in its text (Edit values shows). */
	const canEdit = $derived(
		shown.writesInPlace && parsed.hasValue && editsInPlace(parsed.format)
	);
	// One per document: what was changed in another one isn't this one's to take back. It works on
	// the text the value was read from, which typing may have left behind; `write` checks the text now.
	const valueEdits = $derived.by(() => {
		const doc = shown;
		// With Edit values off, a cell double-clicked: said at the first change, as turning it on would have.
		let said = false;
		return new ValueEdits(() => ({
			on: editing && canEdit,
			text: parsed.readFrom ?? '',
			format: parsed.format,
			value: parsed.value,
			name: doc.dataName,
			reading: parsed.reading,
			write: (c) => {
				if (!editing && !said) sayIfRefused();
				said = true;
				return Promise.resolve(od.write(c));
			},
			// The options name the column or block: the aui file follows, and is written beside the file as edited.
			renamed: (r) => {
				if (doc === od.shown)
					inBackground(od.editOptions((text) => renamedInAui(text, r)));
			}
		}));
	});

	// Options and CSS are small and edited in short bursts; a short debounce keeps typing smooth.
	// What arrives with a document applies at once (ShownDoc's constructor).
	debounced(
		() => shown.auiText,
		200,
		(src) => {
			const doc = shown;
			doc.applyOptions(src);
			keepBeside(STORE.auiText, src);
			inBackground(od.writeBeside('aui'));
			const id = doc.exampleId;
			const own = doc.exampleOptions;
			if (id && own !== undefined) {
				if (sameAui(src, own)) remove(exampleOptionsKey(id));
				else save(exampleOptionsKey(id), src);
			}
		}
	);
	debounced(
		() => shown.css,
		200,
		(src) => {
			shown.appliedCss = src;
			keepBeside(STORE.css, src);
			inBackground(od.writeBeside('css'));
		}
	);
	debounced(
		() => shown.schemaText,
		200,
		() => {
			keepBeside(STORE.schema, schemaToKeep(shown));
			inBackground(od.writeBeside('schema'));
		}
	);

	// An example keeps what the reader changes in its tables at once: there's no file to write, and
	// its own options are a click away (ExampleChangedBar). A file waits for Save view, unless the
	// reader chose to save at once. (A folder's table in Files keeps its own, per folder: FilesPane.)
	/** Tells whether files picked together are compared: Save view writes into their rules file. */
	const comparing = $derived(shown.compared.length > 1);
	/** Holds the aui file read with the files compared that keeps their rules, and how many it holds. */
	const rulesFrom = $derived(comparing ? shown.rulesFrom : undefined);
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
		// The document it is for: another may have opened by the time the write is done.
		const doc = untrack(() => shown);
		if (doc.compared.length < 2) return;
		const r = await ws.saveComparisonRules(doc.compared, src, ask);
		if (r && 'written' in r) doc.rulesName = r.written;
		else if (r)
			toast(
				t('app.rulesFileOwned', { name: r.ownAui, data: r.of }),
				undefined,
				{ tone: 'warn' }
			);
	}

	/**
	 * Keeps what the reader changed in the view in the aui file's text, which its debounce writes
	 * beside the file. In a comparison, only Save view writes its rules file: the reader's Save, asking
	 * which when there is none yet, or each change while saving at once is on and the file is known.
	 */
	const saveView = $derived<SaveView>({
		file: comparing ? comparisonRulesName : shown.auiName,
		invalid: shown.auiRead.invalid,
		atOnce: !!shown.exampleId || display.savesView,
		save: (edits, how) => {
			const doc = untrack(() => shown);
			// An option a folder file's `files` entry set goes back into it; a comparison's go to its rules.
			const routed = comparing
				? { own: edits, folders: new Map<string, AuiEdit[]>() }
				: routedEdits(
						edits,
						untrack(() => fromSidecars.sources)
					);
			if (routed.own.length)
				inBackground(od.editOptions((text) => editAui(text, routed.own)));
			for (const [file, into] of routed.folders)
				inBackground(saveFolderEdits(doc, file, into));
			if (how?.always) display.savesView = true;
			// No file is open then: the options hold the edits by now.
			if (comparing)
				inBackground(saveComparisonRules(doc.auiText, !how?.atOnce));
		}
	});
	/** Lists the aui files the shown document's options come from; none for an example. */
	const auiFilesShown = $derived.by(() =>
		shown.exampleId ? undefined : auiFilesUsed(fromSidecars.sources)
	);
	/** Holds what the header's Save view button shows, in place of the strips above the preview. */
	const viewStatus = new ViewStatus();
	$effect(() =>
		fillViewStatus(viewStatus, {
			saveView,
			edits: viewEdits,
			auiFiles: auiFilesShown,
			openAui: (f) => inBackground(openAui(f))
		})
	);
	/** Writes Save view's edits into the folder's `aui.json` they came from, as it is on disk now, and shows it. */
	async function saveFolderEdits(
		doc: typeof shown,
		file: string,
		edits: AuiEdit[]
	) {
		const isIt = (f: { path?: string }) => (f.path || FOLDER_AUI) === file;
		const read = doc.auiAround.folderAui?.find(isIt)?.text;
		if (read === undefined) return;

		const saved = await ws.editFolderAui(edits, read);
		if ('refused' in saved) {
			toast(
				saved.refused === 'folder'
					? t('app.folderAuiNotSaved', { file })
					: t('app.folderAuiChanged', { file }),
				undefined,
				{ tone: 'error' }
			);
			return;
		}
		doc.auiAround = {
			...doc.auiAround,
			folderAui: doc.auiAround.folderAui?.map((f) =>
				isIt(f) ? { ...f, text: saved.written } : f
			)
		};
	}
	const exampleChanged = $derived(
		!!shown.exampleId
			&& shown.exampleOptions !== undefined
			&& !sameAui(shown.auiText, shown.exampleOptions)
	);
	function resetExample() {
		if (shown.exampleOptions === undefined) return;
		shown.auiText = shown.exampleOptions;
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
					documentShown && shown.jumpedTo?.name === shown.shownName
						? shown.jumpedTo?.path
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
			aui: shown.auiRead,
			folders: shown.auiAround.folderAui,
			compared: shown.auiAround.compared,
			parts: shown.auiAround.parts,
			stated: shown.auiAround.stated,
			schema: shown.schemaText,
			schemaFiles: shown.schemaRefFiles,
			language,
			names: {
				data: shown.dataName ?? 'data.json',
				aui: shown.auiName,
				schema: shown.schemaPath
			},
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
		ownMasks: ownMasks(fromSidecars.sources),
		// An exported comparison says what its rules leave out, as the app does.
		rulesFrom,
		schemaOptions: underOptions,
		schema: shown.schemaText || undefined,
		schemaFiles: shown.schemaRefFiles,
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
	/** Reads a file beside the document: one opened with it, one in its folder, or an example's. */
	const readBeside = async (path: string) =>
		shown.opened.find((f) => f.name === path)?.file
		?? (await ws.fileBeside(path))
		?? (await exampleFile(shown.besideExample, path));
	/** Holds which masks hide nothing, as the preview says them, and the document it says them of. */
	let maskNotes = $state.raw<{ of?: typeof shown; notes: readonly string[] }>({
		notes: []
	});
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
				auiText: shown.auiText,
				css: shown.css,
				schema: shown.schemaText,
				schemaFiles: shown.schemaRefFiles,
				folderAui: shown.auiAround.folderAui
			},
			maskNotes: maskNotes.of === shown ? maskNotes.notes : [],
			title: pageTitle(exportOptions, shown.docName),
			printedName: shown.printedName,
			settings: {
				...settings,
				auiOptions: exportOptions,
				fonts: display.exportFonts
			},
			format: parsed.format,
			error: parsed.error,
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
					const blob = await readBeside(path);
					return blob && new Uint8Array(await blob.arrayBuffer());
				}
			})
		}),
		(schema) => {
			shown.schemaText = schema;
			shown.schemaPath = undefined;
			shown.schemaRefFiles = {};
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
		{ id: 'data', label: 'app.data' },
		{ id: 'aui', label: 'common.aui' },
		{ id: 'css', label: 'app.tabCss' },
		{ id: 'schema', label: 'common.schema' }
	];
	/** Tells whether the Schema tab's text reads as JSON: only then is it written beside the data. */
	const schemaParses = $derived(fitsBeside('schema', shown.schemaText));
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
		return shown.schemaText.trim() ? '•' : undefined;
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
							await onDisk.pickBeside(kind, shown[BESIDE_FIELD[kind]]);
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
				{#if tab === 'schema' && shown.schemaText.trim()}
					<button
						class="file-action small-label"
						disabled={!exporting.canSchema}
						onclick={startInBackground(() => exporting.makeSchemaInTab())}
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
						bind:text={shown.auiText}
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
						bind:value={shown.css}
						{dark}
						measureKey="{display.theme} {fonts}"
						language="css"
						suggest={suggestCss}
					/>
					{#if !shown.css.trim()}
						<EditorIntro
							title={t('app.cssIntroTitle')}
							about={t('app.cssIntro')}
							starters={cssStarters(dataShape())}
							onpick={(picked) => {
								shown.css = picked;
								pane.of.css?.select(picked.length, picked.length);
							}}
						/>
					{/if}
				{:else if id === 'schema'}
					<div class="schema">
						<CodeEditor
							bind:this={pane.of.schema}
							share="schema"
							bind:value={shown.schemaText}
							{dark}
							measureKey="{display.theme} {fonts}"
							language="json"
						/>
						{#if !shown.schemaText.trim()}
							<div class="schema-empty">
								<p>{t('app.schemaEmpty')}</p>
								<button
									class="tool-button"
									disabled={!exporting.canSchema}
									onclick={startInBackground(() => exporting.makeSchemaInTab())}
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
	{#if panelShown === kind}
		<PanelControls
			name={t(PANEL_LABEL[kind])}
			dock={wide ? view.dock : undefined}
			ondock={toggleDock}
			onclose={closePanel}
		/>
	{/if}
{/snippet}
{#snippet panelStrip(kind: PanelKind)}
	{#if panelShown === kind}
		<PanelStrip
			name={t(PANEL_LABEL[kind])}
			dock={wide ? view.dock : undefined}
			ondock={toggleDock}
			onclose={closePanel}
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
		data-slot={first ? shownPanes.indexOf('preview') : 1}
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
				locale={format.locale}
				hideError={restoring}
				onrevealrow={(path, from) => selectPathInEditor(path, from, 'csv')}
				part={shown.partOf?.part}
				onreadall={() => inBackground(od.readWhole())}
				{cells}
				edits={viewEdits}
				{saveView}
				auiFiles={auiFilesShown}
				onopenaui={(f) => inBackground(openAui(f))}
				inMenu
			>
				{#snippet notices()}
					<!-- On Home in Files where it shows; over the document where Files doesn't. -->
					{#if !filesShown}
						{@render reopenBar()}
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
							onpick={(name, encoding) => od.readAs(name, encoding)}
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
					{#if exampleChanged}
						<ExampleChangedBar onreset={resetExample} />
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
				maximizable={false}
				onviewedits={viewEdits.take}
				onschemaerrors={(e) => (shown.schemaErrors = e)}
				onsearchable={(s) => (shown.searchable = { of: parsed.value, ...s })}
				duplicates={parsed.duplicates}
				openLink={async (href) =>
					(await followExampleLink(shown.besideExample?.beside, href, (files) =>
						od.openFiles(files)
					)) ?? followLink(ws, href, openLinked)}
				atHeading={shown.linkedHeading}
				auiOptions={settings.auiOptions}
				choices={viewEdits.choices}
				{cells}
				{rulesFrom}
				ownMasks={settings.ownMasks}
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
				edit={canEdit ? valueEdits : undefined}
				markPaths
				log={parsed.format === 'log'}
				tables={parsed.tables}
				ownSearch={false}
				{find}
				{webMedia}
				imageAnswers={shown.imageAnswers}
				localFile={readBeside}
				filesBeside={() => ws.filesBeside()}
				class="preview-fill fills"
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
		if (held === 'alt' && digit && !(onMac() && typingIn(e.target))) {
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
			&& !typingIn(e.target)
			&& !keysHere
		) {
			e.preventDefault();
			keysHere = appPlaceOf(document.activeElement);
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
			else if (shown.text.trim() && !shown.comparison)
				inBackground(saveAsNew());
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
	onbeforeunload={(e) => {
		// Unsaved changes to a file: the browser asks before the tab closes or reloads.
		if (onDisk.dirty) e.preventDefault();
	}}
/>

<!-- Dropping files anywhere opens them; several at once are combined for comparison. -->
<FileDropTarget
	label={t('app.dropFiles')}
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
			{#if ws.current && onDisk.dirty && !shownPanes.includes('editor')}
				<button
					class="form-control header-button"
					{@attach tooltip(() => t('app.saveTitle'))}
					onclick={startInBackground(() => onDisk.save())}
				>
					{t('common.save')}
				</button>
			{/if}
			{#if canEdit && documentOpen && view.page === 'preview'}
				<EditToggle
					bind:editing={() => editing, setEditing}
					class="form-control header-button"
				/>
			{/if}
			{#if parsed.hasValue && (viewStatus.save || viewStatus.auiFiles.length)}
				<ViewMenu
					status={viewStatus}
					locale={format.locale}
					class="form-control header-button"
				/>
			{/if}
			<ExportMenu
				can={{ fields: exporting.canFields, schema: exporting.canSchema }}
				disabled={!parsed.hasValue || exporting.busy}
				onexport={(as) => exporting.run(as)}
			/>
			<!-- A document made from files shows only as a preview; nothing open, there is no page to switch. -->
			<PageSwitch
				page={view.page === 'preview' || view.page === 'structure'
					? view.page
					: undefined}
				onpick={pickPage}
				hidden={madeFromFiles || !documentOpen}
			/>
		</div>
	</header>

	<div class={['body', { dragging }]}>
		{#if filled === undefined && !madeFromFiles}
			<PanelRail
				kinds={railKinds}
				open={railOpen}
				ontoggle={togglePanelKind}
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
			/>
		{/if}
		<main
			bind:this={mainEl}
			style:--split="{split}%"
			style:--rows="{rows}%"
			class={[`main ${grid}`, { 'under-settings': folders.settingsOpen }]}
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
							<p class="empty">{t('app.empty')}</p>
						{/if}
					</section>
				{:else if pane === 'structure'}
					<section
						class={[`pane screen-only ${SLOT[i]}`, { faded: parsed.error }]}
						aria-label={t('common.structure')}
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
								schema={shown.schemaText || undefined}
								schemaFiles={shown.schemaRefFiles}
								onshowonly={showOnlyPart}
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
	<AskDialog />
	<NameDialog />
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
		/* Edit values: an icon as wide as the header's others; lit while editing is on, as a pressed button. */
		.tools :global(.edit-values) {
			display: inline-flex;
			align-items: center;
			:global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		.tools :global(.edit-values.active) {
			color: var(--color-accent);
			background-color: var(--color-subtle);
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
