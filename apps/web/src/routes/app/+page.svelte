<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	import { isCodeFile } from '@arbitrary-ui/core/infer/wire';
	import type { EditorLanguage } from '#web/editor/languages.ts';
	import { FOLDER_MODES, type FolderMode } from '#web/workspace/listing.ts';
	import { exampleFile } from '#web/example-files.ts';
	import { HOME_FOLDER } from './folder-view';
	import { isHomeTile } from './home';
	import PrintedName from '@arbitrary-ui/viewer/render/PrintedName.svelte';
	import { printPage } from '@arbitrary-ui/viewer/render/printing.svelte.ts';
	import IconX from '~icons/lucide/x';
	import changelogText from '../../../../../CHANGELOG.md?raw';
	import ChangelogButton from '#web/changelog/ChangelogButton.svelte';
	import { statusBarItems } from '@arbitrary-ui/viewer/plugins';
	import { parseChangelog } from '#web/changelog/changelog.ts';
	import { startFreezeRecorder } from '#web/debug/freeze.ts';
	import {
		reportText,
		takeReport,
		type Report
	} from '#web/debug/freeze-store.ts';
	import MonacoEditor from '#web/editor/MonacoEditor.svelte';
	import EditorTabs from './EditorTabs.svelte';
	import ExportMenu, { type ExportAs } from './ExportMenu.svelte';
	import LayoutMenu from './LayoutMenu.svelte';
	import { FileOnDisk } from './file-on-disk.svelte.ts';
	import { whyClosed } from './folder-kinds';
	import { Folders } from './folders.svelte.ts';
	import DeleteDialog from './DeleteDialog.svelte';
	import SchemaMadeBar from './SchemaMadeBar.svelte';
	import {
		schemaFile,
		type SchemaBreaks
	} from '@arbitrary-ui/core/infer/schema-file';
	import { downloadFile } from '@arbitrary-ui/viewer/render/download';
	import { HINTS_URI } from '#web/editor/uris.ts';
	import {
		examples,
		exampleGroups,
		loadExample,
		type LoadedExample
	} from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	// Loads the app's examples and the shipped plugins'.
	const changelog = parseChangelog(changelogText);
	const pluginExamples = Object.values(shippedExamples).flat();
	const allExamples = examples(pluginExamples);
	const groups = exampleGroups(pluginExamples);
	import {
		fieldNamesOf,
		labelsFor,
		parseAllLanguages,
		parseHints,
		parseLabels,
		pathPattern,
		sameHints,
		sharedLabels,
		type Hints,
		type Path
	} from '@arbitrary-ui/core/infer/hints';
	import {
		editHints,
		type HintEdit
	} from '@arbitrary-ui/core/infer/hints-edit';
	import {
		resolvedCatalog,
		resolvedLanguage,
		type PlainKey
	} from '@arbitrary-ui/core/i18n/index';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { messageOf } from '@arbitrary-ui/core/infer/guards';
	import { folderOf, linkInFolder } from '@arbitrary-ui/core/input/folder-path';
	import {
		baseName,
		extensionOf,
		fileStem
	} from '@arbitrary-ui/core/input/file-name';
	import {
		FOLDER_LABELS,
		isBinaryFile,
		isDataFile,
		isLabelsFile,
		isSchemaOfAnother,
		sidecarNames
	} from '@arbitrary-ui/core/input/sidecar';
	import { sidecarHints } from '@arbitrary-ui/core/input/sidecar-hints';
	import { iconFor } from '@arbitrary-ui/viewer/plugins';
	import { exampleFromLink, exampleLink } from '@arbitrary-ui/core/examples';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
	import {
		locate,
		pathAt,
		type TextFormat,
		type TextRange
	} from '@arbitrary-ui/core/infer/locate';
	import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
	import DuplicateKeys from '@arbitrary-ui/viewer/render/DuplicateKeys.svelte';
	import type { CsvProblems } from '@arbitrary-ui/core/infer/csv';
	import CsvWarnings from '@arbitrary-ui/viewer/render/CsvWarnings.svelte';
	import MarkdownAsText from '@arbitrary-ui/viewer/render/MarkdownAsText.svelte';
	import { markdownCheck } from '@arbitrary-ui/viewer/render/markdown-check.svelte.ts';
	import { numberSpellings } from '@arbitrary-ui/core/infer/spelling';
	import {
		altClickedValue,
		readAsText,
		readText,
		withComments
	} from '@arbitrary-ui/viewer/source';
	import type {
		DocumentText,
		Reveal
	} from '@arbitrary-ui/viewer/render/context';
	import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
	import {
		combineFiles,
		type InputFile,
		type SkippedFile
	} from '@arbitrary-ui/core/input/combine';
	import {
		comparisonFiles,
		workFiles,
		type WorkDoc
	} from '@arbitrary-ui/core/input/work-files';
	import type { ZipFile } from '@arbitrary-ui/core/input/zip';
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
	import {
		readAs,
		readFiles,
		uncertain,
		type ReadFile
	} from '@arbitrary-ui/core/input/decode';
	import { receiveFromExtension } from '@arbitrary-ui/core/input/handoff';
	import {
		arrayOf,
		isString,
		load,
		loadJson,
		oneOf,
		recordOf,
		remove,
		save,
		trySave
	} from '@arbitrary-ui/core/input/storage';
	import {
		downloadDataCopy,
		downloadPage,
		downloadWorkFiles
	} from '../../export/download.ts';
	import {
		canCopyWithAddedFields,
		copyWithAddedFields
	} from '@arbitrary-ui/core/infer/data-copy';
	import { pageTitle } from '@arbitrary-ui/viewer/export/page';
	import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
	import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
	import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
	import { toast } from '@arbitrary-ui/viewer/render/toast';
	import { sayFailure } from '@arbitrary-ui/viewer/render/in-background';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { ICON_BUTTON } from '@arbitrary-ui/viewer/render/table-view';
	import IconFilePlus from '~icons/lucide/file-plus';
	import IconFolderPlus from '~icons/lucide/folder-plus';
	import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
	import DisplaySettingsMenu from '@arbitrary-ui/viewer/render/DisplaySettingsMenu.svelte';
	import Outline from '@arbitrary-ui/viewer/render/Outline.svelte';
	import StructureView from '@arbitrary-ui/viewer/render/StructureView.svelte';
	import FindBox from '@arbitrary-ui/viewer/render/FindBox.svelte';
	import FindResults from '@arbitrary-ui/viewer/render/FindResults.svelte';
	import { formatCount, formatList } from '@arbitrary-ui/core/i18n/intl';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import { markdownPlaceName } from '@arbitrary-ui/viewer/render/markdown-names';
	import { DocumentFind } from '@arbitrary-ui/viewer/render/document-find.svelte.ts';
	import SaveViewBar from '@arbitrary-ui/viewer/render/SaveViewBar.svelte';
	import ExampleChangedBar from './ExampleChangedBar.svelte';
	import Banner from './Banner.svelte';
	import EmptyPane from './EmptyPane.svelte';
	import EncodingNotice from './EncodingNotice.svelte';
	import SharedLabels from './SharedLabels.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
	import HintReference from './HintReference.svelte';
	import {
		Workspace,
		isCurrent,
		supported,
		type Current,
		type Loaded,
		type Sidecar
	} from '#web/workspace/workspace.svelte.ts';
	import { openDrop, takeDrop, type Drop } from '#web/workspace/drop.ts';
	import {
		DEFAULT_ROWS,
		initialLayout,
		storedLayout,
		type Pane
	} from './pane-layout.ts';
	/** Names a pane as shown: the reader's kinds, or a file looked at beside a folder's table. */
	type ShownPane = Pane | 'detail';
	import { keepLayout } from './keep-layout.svelte.ts';
	import {
		addressQuery,
		placeOf,
		type Address,
		findLinked,
		readAddress,
		type FolderFile
	} from './address.ts';
	import LinkedFileBar from './LinkedFileBar.svelte';

	type Tab = 'data' | 'hints' | 'css' | 'labels';
	/** Holds an editor pane: the tab it shows and its editors, one per tab. */
	class Editors {
		tab = $state<Tab>('data');
		of: Partial<Record<Tab, MonacoEditor>> = $state({});
		constructor(tab: Tab) {
			this.tab = tab;
		}
	}
	/** Holds a freeze the recorder caught on an earlier visit, shown once. */
	let frozeLast = $state<Report>();
	onMount(() => {
		takeReport()
			.then((r) => {
				if (!r) return;
				frozeLast = r;
				// In dev the server already has it: the recorder posted it to /__freeze when it saved it.
				console.warn(`[freeze recorder]\n${reportText(r)}`);
			})
			.catch(() => {})
			.finally(startFreezeRecorder);
	});

	// A failure nothing handled (a save, an export, a folder that won't list) says so instead of
	// a click doing nothing. A net under the specific messages, not a replacement for them.
	onMount(() => {
		const said = (e: PromiseRejectionEvent) => {
			const r: unknown = e.reason;
			// Monaco's cancelled work and aborted fetches aren't failures.
			if (
				r instanceof Error
				&& (r.name === 'Canceled' || r.name === 'AbortError')
			)
				return;
			sayFailure(r);
		};
		window.addEventListener('unhandledrejection', said);
		return () => window.removeEventListener('unhandledrejection', said);
	});

	const STORE = {
		text: 'arbitrary-ui:text',
		hints: 'arbitrary-ui:hints',
		css: 'arbitrary-ui:css',
		labels: 'arbitrary-ui:labels',
		ownLabels: 'arbitrary-ui:own-labels',
		folderLabels: 'arbitrary-ui:folder-labels',
		folderLabelNames: 'arbitrary-ui:folder-label-names',
		tab2: 'arbitrary-ui:tab-2',
		example: 'arbitrary-ui:example',
		split: 'arbitrary-ui:split',
		resultsHeight: 'arbitrary-ui:results-height',
		tab: 'arbitrary-ui:tab',
		current: 'arbitrary-ui:current',
		hintReference: 'arbitrary-ui:hint-reference',
		referenceShare: 'arbitrary-ui:reference-share'
	};

	/** localStorage holds ~5 MB per origin; bigger documents are not persisted. */
	const MAX_SAVED_CHARS = 2_000_000;

	/** Holds what the address names: the file to open and the layout to show it in (see address.ts). */
	const address = readAddress(location.search);
	/** `?example=huge-table`: a link to one example opens it, as if this browser had nothing open. */
	const linkedExample = address.example
		? exampleFromLink(allExamples, address.example)
		: undefined;
	/** `?folder=handbook&file=docs/setup.md`: a file in a folder this browser remembers, opened once listed. */
	const linkedFile = linkedExample ? undefined : address.inFolder;
	const savedText = linkedExample ? null : load(STORE.text);
	const savedExample = allExamples.find((e) => e.id === load(STORE.example));
	const initialExample =
		linkedExample
		?? (savedText === null ? (savedExample ?? allExamples[0]) : savedExample);
	let text = $state(savedText ?? '');
	let hintsText = $state(load(STORE.hints) ?? '');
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
		const moved = panes[workedIn];
		const other = panes[1 - workedIn];
		const change = async () => {
			panes = side === 'before' ? [moved, other] : [other, moved];
			workedIn = side === 'before' ? 0 : 1;
			stackedChoice = !stacked;
			await tick();
			focusSplitter();
		};
		// The panes glide to their new places: each keeps its element, so a name on it carries over.
		const at = (slot: number) =>
			mainEl.querySelector<HTMLElement>(`:scope > .${SLOT[slot]}`);
		// The splitter isn't named: morphing a line across into a line down would stretch it over the
		// middle of the window. It fades into its new place with the rest of the page.
		const named = [at(workedIn), at(1 - workedIn)];
		if (
			!document.startViewTransition
			|| matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			inBackground(change());
			return;
		}
		name(named[0], 'au-pane-moved');
		name(named[1], 'au-pane-other');
		const transition = document.startViewTransition(change);
		lastDock = transition;
		inBackground(
			transition.finished.finally(() => {
				// A key pressed while it glided started the next one, which needs the names still.
				if (lastDock !== transition) return;
				for (const el of named) name(el, '');
			})
		);
	}
	/** Holds the latest docking's transition: only it takes the names off when it ends. */
	let lastDock: ViewTransition | undefined;

	/** Finds the line between the main area's panes, where there is one. */
	const splitterEl = () =>
		mainEl?.querySelector<HTMLElement>(':scope > [role=separator]') ?? null;

	/** Names an element for a view transition, or takes the name off (''). */
	function name(el: HTMLElement | null, value: string) {
		if (el) el.style.viewTransitionName = value;
	}
	/**
	 * Holds a document about files picked or dropped (a song, a playlist): it names them, and only they
	 * can play it, so it isn't kept for the next visit, when they're gone.
	 */
	let aboutOpened = $state<string>();
	/**
	 * The document is that text, made from the files' tags: it exists only as a preview. Editing
	 * the text changes nothing in the files, so no Data tab; the main area shows the preview alone,
	 * and the reader's panes come back with the next document.
	 */
	const madeFromFiles = $derived(
		aboutOpened !== undefined && text === aboutOpened
	);
	/**
	 * Picks the panes as shown: the reader's, or the preview alone for a document made from files. A
	 * file looked at beside a folder's table takes the pane beside the preview.
	 */
	const shownPanes = $derived.by((): [ShownPane, ShownPane] => {
		if (madeFromFiles) return ['none', 'preview'];
		if (!folders.onShow) return panes;
		// A folder's listing has no text worth editing: the other pane is the clicked file's,
		// waiting for a click when the layout has two panes, there once a file is clicked.
		const previewAt = panes[1] === 'preview' ? 1 : 0;
		const other: ShownPane =
			folders.peeking || panes[1 - previewAt] !== 'none' ? 'detail' : 'none';
		return previewAt ? [other, 'preview'] : ['preview', other];
	});
	const both = $derived(!shownPanes.includes('none'));
	/** Lays out the main area's rows or columns: two panes with the splitter between, or one. */
	const grid = $derived.by(() => {
		if (!both) return 'one';
		return stacked ? 'stacked' : 'side';
	});
	/** Places a pane: the first before the splitter, the second after it. */
	const SLOT = ['slot-1', 'slot-3'];
	const editors = new Editors(
		oneOf<Tab>(load(STORE.tab), ['data', 'hints', 'css', 'labels'], 'data')
	);
	/** Holds the second editor pane, when both panes are editors. */
	const editors2 = new Editors(
		oneOf<Tab>(
			load(STORE.tab2),
			['data', 'hints', 'css', 'labels'],
			editors.tab === 'data' ? 'hints' : 'data'
		)
	);
	/**
	 * Returns the panes with `kind` shown in one of them: in the empty one, else in place of the pane
	 * other than `keep` (the one clicked in), else the editor in the first and anything else in
	 * the second.
	 */
	function withPane(kind: Pane, keep?: number): [Pane, Pane] {
		if (panes.includes(kind)) return panes;
		const empty = panes.indexOf('none');
		if (empty >= 0) return panes.with(empty, kind) as [Pane, Pane];
		if (keep === 0 || keep === 1)
			return panes.with(1 - keep, kind) as [Pane, Pane];
		return kind === 'editor' ? [kind, panes[1]] : [panes[0], kind];
	}
	/** Holds the example the editor still matches; '' once the text is edited away from it. */
	let exampleId = $state(initialExample?.id ?? '');
	/**
	 * Holds the example last picked, edited or not, until something else opens: the files beside it are
	 * what its data names by path (a music block's songs).
	 */
	let besideExample = $state.raw(initialExample);
	/** Holds the text of the picked example; undefined while it is still loading. */
	let loadedText: string | undefined;
	/** Holds the picked example's own hints, to tell the reader's changes from them and to reset to. */
	let exampleHints = $state<string>();
	/** Names where an example's hints, as this browser changed them, are kept: they come back with it. */
	const exampleHintsKey = (id: string) => `arbitrary-ui:example-hints:${id}`;

	/** Holds the reader's files and folders on disk. */
	const ws = new Workspace();

	/** Remembers the last text put in the editor whole, by opening an example or a file rather than typing. */
	let arrived: string | undefined;
	/** Holds the hints that came with it: they apply as it shows, not after the typing pause. */
	let arrivedHints: string | undefined;
	/** Holds the data's JSON Schema, from beside it (see schemaHints). */
	let schemaText = $state('');
	/** Holds the files its `$ref`s reach, by path from its folder. */
	let schemaRefFiles = $state.raw<Record<string, string>>({});
	/** Holds the labels files beside what's open, by language (see labelsFor). */
	let labelsTexts = $state<Record<string, string>>(
		loadJson(STORE.labels, recordOf(isString), {})
	);
	/** Holds its own labels file in every language, when it has one. */
	let ownLabelsText = $state<string | undefined>(
		loadJson<string | undefined>(STORE.ownLabels, isString, undefined)
	);
	/** Holds the `labels.json` of its folder and those above it, nearest first. */
	let folderLabelsTexts = $state.raw<string[]>(
		loadJson(STORE.folderLabels, arrayOf(isString), [])
	);
	/** Says where each of those sits (`01-tables/labels.json`), in the same order. */
	let folderLabelNames = $state.raw<string[]>(
		loadJson(STORE.folderLabelNames, arrayOf(isString), [])
	);

	/** Holds several files open as one comparison: what Export > the files zips while it's unchanged. */
	let comparison = $state.raw<Compared>();
	interface Compared {
		/** Lists every file opened together, sidecars and those left out included. */
		files: (ReadFile | InputFile)[];
		text: string;
		hints: string;
	}
	/** Returns a file's bytes as read; a file read from its bytes (a sound) keeps them in `file`. */
	async function zipped(f: ReadFile | InputFile): Promise<ZipFile> {
		if ('text' in f) return { name: f.name, data: f.text };
		if (f.file && !f.bytes.length)
			return { name: f.name, data: new Uint8Array(await f.file.arrayBuffer()) };
		return { name: f.name, data: f.bytes };
	}
	/**
	 * Returns an example's text as the editor will hold it: without a byte-order mark (a spreadsheet's CSV
	 * starts with one), which the editor drops, so the example would read as edited away.
	 */
	const editorText = (s: string) => s.replace(/^\uFEFF/, '');

	/** Holds a document's text and what came beside it: an example's, a file's, files opened together. */
	type Content = Omit<Loaded, 'file' | 'unreadable'>;

	/** Puts `c` in the editors whole: what isn't in it is empty, not left from before. */
	function showContent(c: Content) {
		arrived = c.text;
		text = c.text;
		hintsText = c.hints ?? '';
		arrivedHints = hintsText;
		css = c.css ?? '';
		labelsTexts = c.labels ?? {};
		ownLabelsText = c.ownLabels;
		folderLabelsTexts = c.folderLabels ?? [];
		folderLabelNames = c.folderLabelNames ?? [];
		schemaText = c.schema ?? '';
		schemaRefFiles = c.schemaFiles ?? {};
	}

	/**
	 * Forgets what belonged to the document shown before something else opens: its files, example,
	 * name, and the banners about them. Leaves `ws.current` to the caller, as `ws.load` sets it.
	 */
	function forgetShown() {
		opened = [];
		openedFolder = undefined;
		openedName = '';
		aboutOpened = undefined;
		comparison = undefined;
		guessed = [];
		exampleId = '';
		besideExample = undefined;
		loadedText = undefined;
		linkedHeading = undefined;
		skippedFiles = [];
		comparedProblems = [];
		onDisk.forget();
		fromBytes = undefined;
		documentHints = undefined;
		folders.leave();
		folders.failure = undefined;
	}

	function apply(l: LoadedExample) {
		comparison = l.files && {
			files: l.files,
			text: l.text,
			hints: l.hints
		};
		guessed = [];
		const body = editorText(l.text);
		loadedText = body;
		showContent({ ...l, text: body });
		exampleHints = l.hints;
		hintsText = (exampleId && load(exampleHintsKey(exampleId))) || l.hints;
		arrivedHints = hintsText;
		documentHints = l.documentHints;
	}

	/** Marks a visit opened by the browser extension to show a response it captured: that wins over the rest. */
	const handedOff =
		new URLSearchParams(location.search).get('from') === 'extension';

	/** A visit the address names nothing for opens on the home page, not on what showed last. */
	const startsHome =
		!linkedExample && !linkedFile && !address.place && !handedOff;

	if (initialExample && !startsHome) {
		loadExample(initialExample).then(
			(l) => {
				// A file from disk opened meanwhile, from the last visit, or the extension handed one over.
				if (ws.current || handedOff) return;
				if (savedText === null) apply(l);
				else {
					loadedText = editorText(l.text);
					exampleHints = l.hints;
				}
			},
			() => toast(t('app.exampleLoadFailed'), undefined, { tone: 'error' })
		);
	}

	/** Shows a file from disk, with the hints and CSS beside it. */
	async function openDoc(at: Current) {
		const d = await ws.load(at);
		if (!d) return;
		forgetShown();
		skippedFiles = d.unreadable ?? [];
		showLoaded(d);
		editors.tab = 'data';
	}

	/** Holds the heading a link named in the file it opened, for the preview to scroll to. */
	let linkedHeading = $state<{ fragment: string }>();

	/** Opens a file in the open document's folder from a link, at the heading it names. */
	async function openLinked(id: string, path: string, fragment?: string) {
		await openDoc({ id, path });
		linkedHeading = fragment ? { fragment } : undefined;
	}

	/**
	 * Follows a relative link in the open document: a file in its opened folder opens here; else the
	 * preview says why not, offering to create a missing one.
	 */
	async function openLinkedFile(href: string): Promise<LinkOpened> {
		const at = ws.current;
		const o = ws.openedOf(at?.id);
		if (!at?.path || !o?.files) return { noFolder: true };
		const target = await linkInFolder(folderOf(at.path), href, (p) =>
			ws.inFolder(at.id, p)
		);
		if (!target) return { missing: true };
		if ('outside' in target) return { outside: true };
		if ('several' in target) return target;
		const { path, fragment } = target;
		if (!path) return { folder: true };
		const { kind, writable } = await ws.kindAt(at.id, path);
		if (kind === 'folder') return { folder: true };
		if (kind === 'file') {
			// On disk, but nothing the app can show (a PDF, an archive).
			if (isBinaryFile(baseName(path))) return { notShown: true };
			await openLinked(at.id, path, fragment);
			return { opened: true };
		}
		const [dir, name] = [folderOf(path), baseName(path)];
		return {
			missing: true,
			// Only what opens here: a new `notes.txt` would be made and then not shown.
			create:
				writable && isDataFile(name)
					? async () => {
							if (
								typeof (await ws.create(at.id, dir, name, 'file')) !== 'string'
							)
								return false;
							await openLinked(at.id, path);
							return true;
						}
					: undefined
		};
	}

	/** Shows the open file as read from disk: on opening it, and again when it changed there. */
	function showLoaded(d: Loaded) {
		readFromBytes(d.file);
		guessed = d.file && uncertain(d.file.decoded) ? [d.file] : [];
		onDisk.read(d);
		showContent(d);
	}

	/** Keeps the open file in step with its copy on disk. */
	const onDisk = new FileOnDisk(ws, {
		text: () => text,
		show: showLoaded,
		guessed: (files) => (guessed = files)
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
		const stop = receiveFromExtension(
			(h) => {
				ws.current = undefined;
				forgetShown();
				showContent({ text: h.text });
				editors.tab = 'data';
			},
			() => toast(t('app.handoffUnreadable'), undefined, { tone: 'error' })
		);
		// The home page shows at once; the opened folders join it as they list.
		if (startsHome) folders.showHome();
		// The launch that opened the page waits in the queue until this takes it; later ones come here too.
		window.launchQueue?.setConsumer(({ files }) =>
			inBackground(openLaunched(files))
		);
		inBackground(
			(async () => {
				await ws.init();
				// The reader may have opened something while the folders were listing: keep it.
				const waiting =
					linkedFile && !handedOff && !ws.current && !opened.length
						? await openFolderFile(linkedFile)
						: undefined;
				// A link to a folder shows it once the folders are listed.
				if (address.place && !handedOff && !linkedExample)
					await showAddress(address);
				// A link's file that can't open yet leaves the page as a visit without it opens.
				if (
					lastFile
					&& !startsHome
					&& !address.place
					&& !handedOff
					&& !linkedExample
					&& !ws.current
					&& !exampleId
				)
					await openDoc(lastFile);
				waitFor(waiting);
			})().finally(() => (restoring = false))
		);
		return () => {
			stop();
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
	/** Describes why a link's file in a folder couldn't open yet. */
	interface Waiting {
		link: FolderFile;
		problem: 'reconnect' | 'unknown' | 'missing' | 'unsupported';
		/** Names the remembered folder to read again. */
		id?: string;
	}
	/** Builds a key for what shows, to tell when the reader opens something else. */
	const shownKey = () =>
		JSON.stringify([ws.current ?? null, exampleId, opened.length]);
	/**
	 * Holds a link's file that couldn't open yet: the banner says why, and the address keeps naming it
	 * until the reader opens something else.
	 */
	let linkWaiting = $state<Waiting & { over: string }>();
	const waitFor = (w: Waiting | undefined) =>
		(linkWaiting = w && { ...w, over: shownKey() });
	$effect(() => {
		if (linkWaiting && shownKey() !== linkWaiting.over) linkWaiting = undefined;
	});
	/** Opens a link's file in a folder where the folder is remembered and may be read; else says why not. */
	async function openFolderFile(
		link: FolderFile
	): Promise<Waiting | undefined> {
		if (!supported()) return { link, problem: 'unsupported' };
		const found = await findLinked(ws.opened, link, (id, p) =>
			ws.inFolder(id, p)
		);
		if ('open' in found) {
			await openDoc(found.open);
			return undefined;
		}
		if ('reconnect' in found)
			return {
				link,
				problem: 'reconnect',
				id: found.reconnect
			};
		return { link, problem: 'missing' in found ? 'missing' : 'unknown' };
	}
	/** Reads the folder again, or picks it, then opens the file of the waiting link: the button's action. */
	async function letLinkOpen() {
		const w = linkWaiting;
		if (!w) return;
		if (w.id) {
			const view = await ws.reconnect(w.id);
			const why = view && whyClosed(view);
			if (why) toast(why, undefined, { tone: 'warn' });
			else waitFor(await openFolderFile(w.link));
			return;
		}
		const o = await ws.pickFolder();
		// Whatever the folder picked is called, the link's path is looked for in it.
		if (o) waitFor(await openFolderFile({ ...w.link, folder: o.entry.name }));
	}

	async function pickExample(id: string) {
		const e = allExamples.find((x) => x.id === id);
		if (!e) return;
		ws.current = undefined;
		forgetShown();
		exampleId = id;
		besideExample = e;
		try {
			const l = await loadExample(e);
			if (exampleId === id) apply(l);
		} catch {
			toast(t('app.exampleLoadFailed'), undefined, { tone: 'error' });
		}
	}

	/** Lists the files that couldn't be read as JSON on the last open or drop. */
	let skippedFiles = $state<SkippedFile[]>([]);
	/** Lists what the labels files compared along with the data say wrong: their wording in the comparison is gone. */
	let comparedProblems = $state<SkippedFile[]>([]);
	let dropping = $state(false);
	let fileInput: HTMLInputElement;

	/** Holds the files last opened or dropped, kept to read one again in another encoding. */
	let opened = $state.raw<ReadFile[]>([]);
	/** Names the folder they are, when they were played together from one (see showFiles). */
	let openedFolder = $state<string>();
	/** Lists shown files whose encoding was guessed or picked rather than known. */
	let guessed = $state.raw<ReadFile[]>([]);

	async function openFiles(list: FileList | File[], folder?: string) {
		const { read, unreadable } = await readFiles(list, ws.textLocale);
		showFiles(read, unreadable, folder);
	}

	/**
	 * Opens what was dropped: a folder as Open folder opens it, files as Open files… does; where the
	 * browser can't keep them, read once, and a folder's files said to be.
	 */
	async function openDropped(drop: Drop) {
		const opens = await openDrop(ws, drop);
		if (!opens) return;
		if ('open' in opens) await openDoc(opens.open);
		else if ('compare' in opens) {
			const { read, unreadable } = await ws.readFiles(opens.compare);
			showFiles(read, unreadable);
		} else {
			const { once, folders } = opens;
			await openFiles(once, folders.length === 1 ? folders[0] : undefined);
			if (folders.length)
				toast(
					t('app.droppedFolderOnce', {
						names: formatList(format.locale, 'conjunction', folders)
					}),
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
			guessed = [f];
			onDisk.text = f.decoded.text;
			arrived = f.decoded.text;
			text = f.decoded.text;
			return;
		}
		showFiles(opened.map((f) => (f.name === name ? readAs(f, encoding) : f)));
	}

	/**
	 * One file loads as is; several become one document to compare (see combineFiles). `folder`
	 * names them when they are a folder's (its songs, played together).
	 */
	function showFiles(
		read: ReadFile[],
		unreadable: SkippedFile[] = [],
		folder?: string
	) {
		// None could be read: what is shown stays, and the reader learns why.
		if (read.length === 0) {
			skippedFiles = unreadable;
			return;
		}
		if (read.length === 1) readFromBytes(read[0]);
		// Opened as what their bytes are, not their names: said, so a wrong name gets fixed.
		const misnamed = read.filter((f) => f.misnamed).map((f) => f.name);
		if (misnamed.length)
			toast(
				t('app.misnamed', {
					names: formatList(format.locale, 'conjunction', misnamed)
				}),
				undefined,
				{ tone: 'warn' }
			);
		const all = read.map((f) => ({ name: f.name, text: f.decoded.text }));
		// Labels files dropped with their data apply to it rather than being data themselves.
		// A schema dropped with its data describes it; dropped alone, it's data to look at.
		const names = all.map((f) => f.name);
		const schemaOf = (data: string) =>
			all.find((f) => f.name === sidecarNames(data).schema);
		const files = all.filter(
			(f) => !isLabelsFile(f.name) && !isSchemaOfAnother(f.name, names)
		);
		if (files.length === 0) {
			if (unreadable.length) skippedFiles = unreadable;
			return;
		}
		const c = combineFiles([
			...files,
			...all.filter((f) => isLabelsFile(f.name))
		]);
		const skipped = [...unreadable, ...c.skipped];
		if (!c.text) {
			skippedFiles = skipped;
			return;
		}
		ws.current = undefined;
		forgetShown();
		// One file read from its bytes keeps what it states; files compared together don't.
		if (read.length === 1) documentHints = read[0].hints;
		opened = read;
		openedFolder = folder;
		guessed = read.filter((f) => uncertain(f.decoded));
		skippedFiles = skipped;
		// One data file keeps its labels files as they are: their problems come with the rest beside it.
		comparedProblems = c.sources.length > 1 ? c.problems : [];
		comparison =
			c.sources.length > 1
				? {
						files: read,
						text: c.text,
						hints: c.hints ?? ''
					}
				: undefined;
		openedName = folder ?? files.map((f) => fileStem(f.name)).join(' + ');
		aboutOpened = read.some((f) => f.value) ? c.text : undefined;
		const folderLabels = c.labels.folders ?? [];
		showContent({
			text: c.text,
			hints: c.hints,
			labels: c.labels.byLanguage,
			ownLabels: c.labels.own,
			folderLabels,
			folderLabelNames: folderLabels.map(() => FOLDER_LABELS),
			schema: files.length === 1 ? schemaOf(files[0].name)?.text : undefined
		});
		editors.tab = 'data';
	}

	/** Shows folders as tables of their files: the home page, the examples, a folder opened. */
	const folders = new Folders(
		ws,
		{
			text: () => text,
			exampleId: () => exampleId,
			showListing: (rows, hints, name) => {
				ws.current = undefined;
				forgetShown();
				openedName = name;
				showContent({ text: '', hints });
				showValue(rows, hints);
			},
			updateListing: (rows, hints) => {
				if (hints !== hintsText) {
					hintsText = hints;
					arrivedHints = hints;
				}
				showValue(rows, hints);
			},
			openDoc,
			openExample: (id) => {
				exampleId = id;
				return pickExample(id);
			},
			showFiles,
			pickFiles,
			numberLocale: () => format.locale,
			peekDoc: (read) => ({
				text: read.text,
				value: read.value,
				name: read.name,
				hints: parseHints(read.hints || '{}').hints,
				css: read.css ?? '',
				format,
				paging: display.paging,
				theme: display.themeCss,
				language,
				mode: theme === 'system' ? undefined : theme,
				fonts,
				brand: false
			})
		},
		groups,
		allExamples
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
			showFiles(read, unreadable);
		} else if (picked[0]) await openDoc(picked[0]);
	}
	/** Opens files the system opened with the installed app ("Open with"), as files picked here are. */
	async function openLaunched(handles: readonly FileSystemHandle[]) {
		const files = handles.filter(
			(h): h is FileSystemFileHandle => h.kind === 'file'
		);
		if (files.length) await openPicked(await ws.addFiles(files));
	}

	/** Shows what an address names: an example, a file in a folder, a folder; else the home page. */
	async function showAddress(a: Address) {
		const e = a.example && exampleFromLink(allExamples, a.example);
		if (e) {
			exampleId = e.id;
			await pickExample(e.id);
			return;
		}
		if (a.inFolder) {
			waitFor(await openFolderFile(a.inFolder));
			return;
		}
		if (a.place && (await folders.showPlace(a.place))) return;
		folders.showHome();
	}

	/** Gives each mode's button its label, and a tooltip where the label is a letter. */
	const FOLDER_MODE_LABELS: Record<
		FolderMode,
		() => { label: string; title?: string }
	> = {
		details: () => ({ label: t('app.folderDetails') }),
		tree: () => ({ label: t('table.tree') }),
		small: () => ({
			label: t('app.iconsSmall'),
			title: t('app.iconsSmallTitle')
		}),
		medium: () => ({
			label: t('app.iconsMedium'),
			title: t('app.iconsMediumTitle')
		}),
		large: () => ({
			label: t('app.iconsLarge'),
			title: t('app.iconsLargeTitle')
		})
	};

	const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

	// Raw: the document is never mutated, and deep proxies made walking 100k rows ~100x slower.
	let parsed = $state.raw<unknown>(undefined);
	let comments = $state.raw<Hints>();
	/** Holds the text itself, when `parsed` is just that text read as JSON: the schema check copies it instead. */
	let parsedSource = $state.raw<{ text: string }>();
	/** Holds the text `parsed` was read from and how: a value shown as code shows it as written. */
	let parsedText = $state.raw<DocumentText>();
	/** Holds the text the data was parsed from, where the outline can read its numbers as written. */
	let spelledFrom = $state.raw<{ text: string; format: 'json' | 'yaml' }>();
	const spellings = $derived.by(() => {
		const from = spelledFrom;
		return (
			from
			&& ((path: Path, limit: number) =>
				numberSpellings(from.text, from.format, path, limit))
		);
	});
	let hasValue = $state(false);
	let error = $state<string>();
	/** Lists keys the text writes more than once in an object: the document shows the last of each. */
	let duplicates = $state.raw<DuplicateKey[]>();
	/** Holds what in a CSV's text the reader is told about: stray quotes, rows wider than the header. */
	let csvProblems = $state.raw<CsvProblems>();
	/** Marks a markdown file shown as its text: laying it out would take too long (markdownCheck). */
	let markdownAsText = $state(false);
	/** Holds what the data was last read as; it stays while half-typed text fails to parse. */
	let textFormat = $state<TextFormat>('json');
	/** Marks tab-separated data, for the file name shown. */
	let tabs = $state(false);

	/** Names the open file: in a folder by its path, a single file by its own. */
	const currentName = $derived.by(() => {
		const at = ws.current;
		if (!at) return undefined;
		if (at.path !== undefined) return baseName(at.path);
		return ws.openedOf(at.id)?.entry.name;
	});
	/** Holds a single-file example's own file name (`33-claude-md-with-a-soundtrack.md`); a folder example has none. */
	const exampleFileName = $derived(
		allExamples.find((e) => e.id === exampleId)?.file
	);
	/** Gives the name the header shows: the open file, the example, the folder played, or the files dropped or picked. */
	const shownName = $derived(
		currentName
			?? exampleFileName
			?? (exampleId
				? `${exampleId}.${textFormat === 'csv' && tabs ? 'tsv' : textFormat}`
				: (openedFolder
					?? (opened.map((f) => f.name).join(' + ') || undefined)))
	);
	/** Holds the shown file's name, for what only a name says: a `.md` file is markdown. */
	const dataName = $derived(
		currentName
			?? exampleFileName
			?? (opened.length === 1 ? opened[0].name : undefined)
	);
	/** Source code shows as its text: the editor neither colours it as data nor formats it as JSON. */
	const codeFile = $derived(!!dataName && isCodeFile(dataName));
	/** Picks what the data editor colours the text as. */
	const dataLanguage = $derived.by((): EditorLanguage => {
		if (codeFile) {
			const ext = dataName && extensionOf(dataName);
			return ext === 'css' || ext === 'sql' ? ext : 'plaintext';
		}
		return textFormat === 'json'
			|| textFormat === 'yaml'
			|| textFormat === 'xml'
			|| textFormat === 'markdown'
			? textFormat
			: 'plaintext';
	});

	/**
	 * Holds a document that shows as a value rather than as the editor's text: a file read from its
	 * bytes, while the editor holds its text unchanged (edited, the text is read instead), or a
	 * folder's rows, with no text at all.
	 */
	let fromBytes: { text: string; value: unknown } | undefined;
	/** Holds what the shown file states about how it shows (a workbook's number formats), under every other hint. */
	let documentHints = $state.raw<Hints>();
	/** Shows `value` with `hints` as the document, the editor's text left empty: a folder's table. */
	function showValue(value: unknown, hints: string) {
		fromBytes = { text: '', value };
		applyHints(hints);
		parse(text);
	}
	/** A pane on a document made from files shows Hints for Data; its choice comes back after. */
	const tabOf = (pane: Editors): Tab =>
		madeFromFiles && pane.tab === 'data' ? 'hints' : pane.tab;
	function readFromBytes(f: ReadFile | undefined) {
		if (f?.value) fromBytes = { text: f.decoded.text, value: f.value };
		documentHints = f?.hints;
	}

	function parse(src: string) {
		if (src === fromBytes?.text) {
			parsed = fromBytes.value;
			comments = undefined;
			parsedSource = undefined;
			parsedText = undefined;
			spelledFrom = undefined;
			textFormat = 'json';
			tabs = false;
			hasValue = true;
			error = undefined;
			duplicates = undefined;
			csvProblems = undefined;
			markdownAsText = false;
			return;
		}
		if (!src.trim()) {
			hasValue = false;
			error = undefined;
			duplicates = undefined;
			csvProblems = undefined;
			markdownAsText = false;
			return;
		}
		// A long markdown text is first timed in a worker: reading one on the page could freeze it. Until
		// that is done, the last document stays; then this reads the text the editor holds by then.
		const verdict = markdownCheck.verdict(src, dataName, () => parse(text));
		if (verdict === 'checking') return;
		try {
			const r = verdict === 'slow' ? readAsText(src) : readText(src, dataName);
			parsed = r.value;
			comments = r.comments;
			duplicates = r.duplicates;
			csvProblems = r.csvProblems;
			markdownAsText = !!r.markdownAsText;
			parsedSource = r.source;
			parsedText = r.text;
			const spelledAs = parsedSource ? 'json' : r.parsed.yaml && 'yaml';
			spelledFrom = spelledAs ? { text: src, format: spelledAs } : undefined;
			textFormat = r.textFormat;
			tabs = r.parsed.csv === '\t';
			hasValue = true;
			error = undefined;
		} catch (e) {
			error = messageOf(e);
		}
	}

	/** Alt+click on a value selects it in the data editor, opening the editor if it's hidden. */
	/**
	 * Goes up a folder on Backspace while a folder's table shows, as a file manager does; not while
	 * typing (the table's search, a filter).
	 */
	function upAFolder(e: KeyboardEvent) {
		if (
			e.key !== 'Backspace'
			|| e.ctrlKey
			|| e.metaKey
			|| e.altKey
			|| e.shiftKey
			|| e.defaultPrevented
			|| !folders.onShow
		)
			return;
		const at = e.target;
		if (
			at instanceof HTMLElement
			&& (at.isContentEditable || at.matches('input, textarea, select'))
		)
			return;
		e.preventDefault();
		folders.up();
	}

	async function showInEditor(e: MouseEvent) {
		const hit = altClickedValue(e, text, textFormat);
		if (!hit) return;
		e.preventDefault();
		e.stopPropagation();
		if (hit.range) await selectInEditor(hit.range, e.currentTarget as Element);
	}

	/** Selects `range` in the data editor, opening it beside the pane `from` sits in if it's hidden. */
	async function selectInEditor(range: TextRange, from: Element) {
		if (madeFromFiles) return;
		const slot = from.closest<HTMLElement>('[data-slot]')?.dataset.slot;
		panes = withPane('editor', slot === undefined ? undefined : Number(slot));
		// The second editor pane when it already shows the data, else the first.
		const pane =
			both
			&& panes[1] === 'editor'
			&& editors2.tab === 'data'
			&& editors.tab !== 'data'
				? editors2
				: editors;
		pane.tab = 'data';
		await tick();
		pane.of.data?.select(range.start, range.end);
	}

	/**
	 * Selects the value at `path` in the data editor, as selectInEditor does, where the text has it, found
	 * as `format` lays the text out.
	 */
	function selectPathInEditor(
		path: Path,
		from: Element,
		format: TextFormat = textFormat
	) {
		const range = locate(text, path, format);
		if (range) inBackground(selectInEditor(range, from));
	}

	let outlinePane = $state<HTMLElement>();
	/**
	 * Brings a markdown heading picked in the outline pane into view in the preview where one
	 * shows, else selected in the editor.
	 */
	function goToHeading(path: Path, from: Element | undefined) {
		if (shownPanes.includes('preview') || !from) revealPath(path);
		else selectPathInEditor(path, from);
	}

	/** Holds what the preview should bring into view: the value at the editor's cursor, or the match found. */
	let reveal = $state<Reveal>();
	/** Brings `path` into view in the preview, again if it is already the one shown. */
	const revealPath = (path: Path) =>
		(reveal = { path, seq: untrack(() => reveal?.seq ?? 0) + 1 });
	/**
	 * Runs one find over the document for every pane that shows it: the preview, the outline and the
	 * structure mark its matches and follow the one gone to. The editor keeps its own Ctrl+F.
	 */
	const find = new DocumentFind();
	$effect(() => {
		const v = parsed;
		untrack(() => find.setDocument(v));
	});
	$effect(() => {
		const c = find.current;
		if (c) untrack(() => revealPath(c.path));
	});
	/** Runs the find over the file clicked beside a folder's table, as its pane read it. */
	const peekFind = new DocumentFind();
	/** Holds what the clicked file's pane should bring into view: the match found. */
	let peekReveal = $state<Reveal>();
	$effect(() => {
		const c = peekFind.current;
		if (c)
			untrack(
				() => (peekReveal = { path: c.path, seq: (peekReveal?.seq ?? 0) + 1 })
			);
	});
	/** Remembers whether the pane last clicked or gone into is the clicked file's: the status bar's find searches that. */
	let findsPeek = $state(false);
	/** Holds the find the status bar's box drives: the clicked file's while it was last in use, else the document's. */
	const finding = $derived(findsPeek && folders.peeking ? peekFind : find);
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
	/** Names what the status bar's find searches, for its box: the folder or file on show, or the file clicked beside it. */
	const findingName = $derived(
		finding === peekFind
			? folders.peeking?.doc.name
			: (folders.trail.at(-1)?.name ?? shownName)
	);
	/** Notes which pane a click or the keyboard went into, for the status bar's find. */
	function notePane(e: Event) {
		findsPeek = !!(e.target as Element).closest('.detail-pane');
		const slot = (e.target as Element).closest(
			'.main > .slot-1, .main > .slot-3'
		);
		if (slot) workedIn = slot.classList.contains('slot-1') ? 0 : 1;
	}
	/** A pane shows the data, not only an editor: the status bar's find has something to find in. */
	const findable = $derived(
		!!folders.peeking
			|| shownPanes.some(
				(p) => p === 'preview' || p === 'outline' || p === 'structure'
			)
	);
	let findInput = $state<HTMLInputElement>();
	/**
	 * Holds the list of matches above the status bar's box: opened by typing or going into the box, it
	 * covers nothing, so it stays while the reader looks at the data; Esc or its button puts it away.
	 */
	let findListOpen = $state(false);
	const findResults = $props.id();
	/** Holds where the data editor's cursor rests, as a path into the data, for the header. */
	let cursorPath = $state<Path>();
	/** Holds where the hints editor's cursor rests, for the reference beside it. */
	let hintsCursor = $state<number>();
	/** Holds whether the hints reference beside the Hints tab is shown, as the reader last left it. */
	let hintReference = $state(load(STORE.hintReference) === 'on');
	$effect(() => {
		if (hintReference) save(STORE.hintReference, 'on');
		else remove(STORE.hintReference);
	});
	/** Holds the reference's share of the hints tab, in percent; under the hints where the tab is narrow. */
	let referenceShare = $state(
		Math.min(85, Math.max(15, Number(load(STORE.referenceShare)) || 40))
	);
	$effect(() => save(STORE.referenceShare, String(Math.round(referenceShare))));
	let hintsSplitEl = $state<HTMLElement>();
	let hintsSplitWidth = $state(0);
	const referenceStacked = $derived(
		hintsSplitWidth > 0 && hintsSplitWidth < 640
	);
	function referenceAt(e: PointerEvent) {
		const r = hintsSplitEl!.getBoundingClientRect();
		return referenceStacked
			? ((r.bottom - e.clientY) / r.height) * 100
			: ((r.right - e.clientX) / r.width) * 100;
	}
	$effect(() => {
		void shownName;
		cursorPath = undefined;
	});
	function showInPreview(offset: number) {
		// The outline follows the cursor as well as the preview does.
		if (!panes.includes('outline')) panes = withPane('preview');
		revealPath(pathAt(text, offset, textFormat));
	}

	/**
	 * Parses `src` with its own hints when it arrived with them, so it is drawn once and never with
	 * the last document's: a big table under the home page's `tiles` view built every row as a tile.
	 */
	function parseWithOwnHints(src: string) {
		if (
			src === arrived
			&& arrivedHints !== undefined
			&& arrivedHints === hintsText
		)
			applyHints(arrivedHints);
		parse(src);
	}
	parse(untrack(() => text));
	debounced(
		() => text,
		// Parsing 10 MB takes ~15 ms, so large documents wait longer for typing to pause.
		// Text that arrived whole, from an example or a file, isn't being typed: no wait.
		(src) => (src === arrived ? 0 : 150 + Math.min(1000, src.length / 20_000)),
		(src) => {
			parseWithOwnHints(src);
			if (loadedText !== undefined && src !== loadedText) exampleId = '';
			// Not kept (too big, storage full, or about files the next visit won't have): the older
			// text mustn't come back on the next visit.
			if (
				src === aboutOpened
				|| src.length > MAX_SAVED_CHARS
				|| !trySave(STORE.text, src)
			)
				remove(STORE.text);
		}
	);

	// What the text reads as depends on its file's name too (`.md` is markdown). The last visit's
	// file comes back after its saved text was read, under no name, and with the same text, which
	// the parse above never reads again: a new name reads it again.
	let parsedName = untrack(() => dataName);
	$effect(() => {
		const name = dataName;
		if (name === parsedName) return;
		parsedName = name;
		untrack(() => parseWithOwnHints(text));
	});

	/** Holds what the reader changed in the preview's tables against the hints: Save to hints writes it. */
	let viewEdits = $state.raw<HintEdit[]>([]);
	/** Counts Discards: each makes the preview anew, as the hints describe it. */
	let previewRun = $state(0);

	// Hints and CSS are small and edited in short bursts; a short debounce keeps typing smooth.
	let hints = $state(parseHints(untrack(() => hintsText)));
	/** Remembers the hints text `hints` was read from: the same text again is read once. */
	let hintsFrom = untrack(() => hintsText);
	/** Applies hints text as the preview reads it; half-typed JSON keeps the last that parsed. */
	function applyHints(src: string) {
		if (src === hintsFrom) return;
		hintsFrom = src;
		const next = parseHints(src);
		hints = next.invalid
			? { ...next, hints: untrack(() => hints.hints) }
			: next;
	}
	let appliedCss = $state(untrack(() => css));
	debounced(
		() => hintsText,
		200,
		(src) => {
			applyHints(src);
			save(STORE.hints, src);
			// Beside an open file only once they parse: half-typed JSON there would break its reader.
			if (!hints.invalid) inBackground(onDisk.saveBeside('hints', src));
			const id = untrack(() => exampleId);
			const own = untrack(() => exampleHints);
			if (id && own !== undefined) {
				if (sameHints(src, own)) remove(exampleHintsKey(id));
				else save(exampleHintsKey(id), src);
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

	/** Holds the reader's display settings: the viewer package keeps them, as it does for the extension's panels. */
	const display = new DisplaySettings();
	display.apply();

	// An example keeps what the reader changes in its tables at once: there's no file to write, and
	// its own hints are a click away (ExampleChangedBar). So does a folder's table, per folder in
	// this browser: a file written into the folder for a column sorted would litter it. A file
	// waits for Save to hints, unless the reader chose to save at once.
	const keepsView = $derived(
		(!!exampleId || !!folders.onShow || display.savesView) && !hints.invalid
	);
	$effect(() => {
		const edits = viewEdits;
		if (!keepsView || !edits.length) return;
		const id = setTimeout(() => {
			hintsText = folders.onShow
				? folders.keepEdits(edits)
				: editHints(
						untrack(() => hintsText),
						edits
					);
		}, 300);
		return () => clearTimeout(id);
	});
	const exampleChanged = $derived(
		!!exampleId
			&& exampleHints !== undefined
			&& !sameHints(hintsText, exampleHints)
	);
	function resetExample() {
		if (exampleHints === undefined) return;
		hintsText = exampleHints;
		remove(exampleHintsKey(exampleId));
		previewRun++;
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
	/** Holds where the current history entry is: going somewhere else is a step Back undoes. */
	let placeNow = placeOf(location.search);
	/** The address was written once since the visit began. */
	let addressWritten = false;
	/** Holds where Back or Forward went, while it opens: the address already names it, so it isn't written. */
	let goingTo = $state<string>();
	// Back and Forward show what the address they land on names.
	onMount(() => {
		const went = () => {
			const to = placeOf(location.search);
			goingTo = to;
			placeNow = to;
			inBackground(
				showAddress(readAddress(location.search)).finally(() => {
					goingTo = undefined;
				})
			);
		};
		addEventListener('popstate', went);
		return () => removeEventListener('popstate', went);
	});
	// The address names what shows, so copying it gives a link that shows the same: the example,
	// the file in a remembered folder or the folder shown (text pasted or files opened once have no
	// address), and the layout. Somewhere else is a new history entry, for Back; the layout changes
	// in place.
	$effect(() => {
		// Until the remembered folders are listed, a folder on show has no name to write yet.
		if (restoring) return;
		const e = allExamples.find((x) => x.id === exampleId);
		const search = addressQuery(location.search, {
			example: linkWaiting || !e ? undefined : exampleLink(e),
			inFolder: linkWaiting?.link ?? shownInFolder,
			place: folders.place,
			panes,
			stacked
		});
		if (goingTo !== undefined || search === location.search) return;
		const place = placeOf(search);
		// What the visit opened on corrects the address it came with; only moving on is a step.
		const step = place !== placeNow && addressWritten;
		addressWritten = true;
		placeNow = place;
		// The page's own address with only its query changed: already resolved, and resolve() takes no query.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		goto(`${location.pathname}${search}${location.hash}`, {
			state: page.state,
			shallow: true,
			replace: !step
		});
	});
	$effect(() => save(STORE.example, exampleId));
	$effect(() => save(STORE.tab, editors.tab));
	$effect(() => save(STORE.tab2, editors2.tab));
	/** A shown editor pane has the data open. */
	const dataShown = $derived(
		(shownPanes.includes('editor') && tabOf(editors) === 'data')
			|| (shownPanes[0] === 'editor'
				&& shownPanes[1] === 'editor'
				&& tabOf(editors2) === 'data')
	);

	const theme = $derived(display.theme);
	const dark = $derived(display.dark);
	const fonts = $derived(display.fonts);
	const webMedia = display.webMedia;
	const format = $derived(display.format);
	/** Holds the reader's language: the picked locale, else the browser's. */
	const language = $derived(display.language);
	/** The Labels tab edits the data's own file in every language, when it has one. */
	const editsOwnLabels = $derived(ownLabelsText !== undefined);
	/**
	 * Otherwise picks the labels file to edit: the one in the reader's language, regional or not, else
	 * a new one for the language without its region. Another language's file only fills in for display.
	 */
	const labelsLang = $derived.by(() => {
		const base = language.split('-')[0];
		return (
			Object.keys(labelsTexts).find((k) =>
				[language, base].some((l) => l.toLowerCase() === k.toLowerCase())
			) ?? base.toLowerCase()
		);
	});
	const labelsText = $derived(
		editsOwnLabels ? (ownLabelsText ?? '') : (labelsTexts[labelsLang] ?? '')
	);
	/** Names the file the Labels tab edits. */
	const labelsSidecar = $derived<Sidecar>(
		editsOwnLabels ? 'ownLabels' : `labels:${labelsLang}`
	);
	/** Parses that file: its errors show under the preview. */
	const editedLabels = $derived(
		editsOwnLabels
			? parseAllLanguages(labelsText)
			: { ...parseLabels(labelsText), lang: labelsLang }
	);
	debounced(
		() => labelsText,
		200,
		(src) => {
			save(STORE.labels, JSON.stringify(labelsTexts));
			save(STORE.ownLabels, JSON.stringify(ownLabelsText ?? null));
			// Beside an open file only once they parse, as hints.
			if (!editedLabels.invalid)
				inBackground(onDisk.saveBeside(labelsSidecar, src));
		}
	);
	$effect(() => save(STORE.folderLabels, JSON.stringify(folderLabelsTexts)));
	$effect(() => save(STORE.folderLabelNames, JSON.stringify(folderLabelNames)));
	/** Holds what the data's own labels files word, in the reader's language: the Labels tab edits these. */
	const ownLabels = $derived(
		labelsFor({ byLanguage: labelsTexts, own: ownLabelsText }, language)
	);
	/** Lists the fields the folders' shared labels.json word, and which file: shown read only beside them. */
	const shared = $derived(
		sharedLabels(
			folderLabelsTexts.map((text, i) => ({
				name: folderLabelNames[i] ?? FOLDER_LABELS,
				text
			})),
			language,
			fieldNamesOf(parsed),
			ownLabels
		)
	);
	/** Combines the hints with every labels file's wording in the reader's language, and the schema's beneath. */
	const fromSidecars = $derived(
		sidecarHints({
			hints: hints.hints,
			labels: labelsTexts,
			ownLabels: ownLabelsText,
			folderLabels: folderLabelsTexts,
			schema: schemaText,
			schemaFiles: schemaRefFiles,
			language,
			names: {
				data: currentName ?? 'data.json',
				folderLabels: folderLabelNames
			}
		})
	);
	/** Lists what the files beside the data say wrong, but the labels file being edited: its errors show apart. */
	const sidecarProblems = $derived.by(() => {
		const names = sidecarNames(currentName ?? 'data.json');
		const edited = editsOwnLabels ? names.ownLabels : names.labels(labelsLang);
		return [
			...comparedProblems,
			...fromSidecars.problems.filter((p) => p.name !== edited)
		];
	});
	const shownHints = $derived(fromSidecars.hints);
	/** Holds what goes under the reader's hints: the schema's, and a YAML file's comments as descriptions. */
	const underHints = $derived(
		withComments(comments, fromSidecars.schemaHints, documentHints)
	);
	/** Holds the names of the files last opened by picking or dropping, for naming an export. */
	let openedName = $state('');
	const docName = $derived(
		(currentName && fileStem(currentName))
			|| allExamples.find((e) => e.id === exampleId)?.name
			|| openedName
			|| 'Arbitrary UI'
	);
	/** Holds the name printed under the document, and carried in an export for its print. */
	const printedName = $derived(currentName || docName);
	/** Holds how the preview shows the document, and so how an export of it shows it too. */
	const settings: ViewerSettings = $derived({
		hints: shownHints,
		schemaHints: underHints,
		schema: schemaText || undefined,
		schemaFiles: schemaRefFiles,
		format,
		paging: display.paging,
		theme: display.themeCss,
		css: appliedCss,
		language,
		mode: theme === 'system' ? undefined : theme,
		fonts
	});
	let exporting = $state(false);
	async function exportPage() {
		exporting = true;
		try {
			await downloadPage({
				...settings,
				title: pageTitle(shownHints, docName),
				fileName: printedName,
				value: parsed,
				log: textFormat === 'log',
				catalogs: { [language]: resolvedCatalog(language, ws.catalogs) }
			});
		} finally {
			exporting = false;
		}
	}
	/** Zips the data and what lies beside it, as the app holds them now. */
	async function exportFiles() {
		exporting = true;
		try {
			const doc: WorkDoc = {
				name: dataName ?? `${docName}.${textFormat}`,
				text,
				value: parsed,
				hints: settings.hints,
				hintsText,
				css,
				schema: schemaText,
				schemaFiles: schemaRefFiles,
				labels: labelsTexts,
				ownLabels: ownLabelsText,
				folderLabels: folderLabelsTexts
			};
			const c = comparison;
			await downloadWorkFiles(
				pageTitle(shownHints, docName),
				c
					? comparisonFiles(
							{ ...c, files: await Promise.all(c.files.map(zipped)) },
							doc
						)
					: workFiles(doc)
			);
		} finally {
			exporting = false;
		}
	}
	/** Holds the data's file name, for what only a name says (markdown) and for naming a copy. */
	const exportName = $derived(dataName ?? `${docName}.${textFormat}`);
	/** A copy needs text that reads: half-typed, there's only the last good rendering. */
	const canExportFields = $derived(
		!error && canCopyWithAddedFields(exportName)
	);
	/** Exports the data again, in its format, with the columns its hints add as real fields. */
	function exportAddedFields() {
		const copy = copyWithAddedFields(text, exportName, shownHints, underHints);
		if (copy) downloadDataCopy(copy);
	}
	/** A schema describes one document's data: not a comparison's, a markdown text's or half-typed text's. */
	const canExportSchema = $derived(
		!error && !comparison && textFormat !== 'markdown'
	);
	/** Holds the schema Export made last, for the bar that says where it went and what it leaves out. */
	let schemaMade = $state.raw<
		SchemaBreaks & { name: string; beside: boolean; of: string }
	>();
	/**
	 * Exports the data's JSON Schema, as `infer-schema` writes it: beside the open file, where the page reads
	 * it at once, else downloaded.
	 */
	async function exportSchema() {
		const name = sidecarNames(exportName).schema;
		if (
			ws.current
			&& schemaText.trim()
			&& !confirm(t('app.schemaReplace', { name }))
		)
			return;
		const made = schemaFile(parsed);
		let beside = false;
		if (ws.current) {
			const saved = await ws.saveSidecar('schema', made.text);
			beside =
				saved !== 'needs-pick' || (await ws.pickSidecar('schema', made.text));
			if (!beside) return;
			schemaText = made.text;
			schemaRefFiles = {};
		} else
			downloadFile(name, made.text, 'application/schema+json;charset=utf-8');
		schemaMade = {
			...made,
			name,
			beside,
			of: exportName
		};
	}
	function exportNow(as: ExportAs) {
		// The browser's print dialog saves the PDF.
		if (as === 'pdf') printPage();
		else if (as === 'files') inBackground(exportFiles());
		else if (as === 'fields') exportAddedFields();
		else if (as === 'schema') inBackground(exportSchema());
		else inBackground(exportPage());
	}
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
	let split = $state(Number(load(STORE.split)) || 50);
	/** Holds the first pane's share of the height, in %, when one is above the other. */
	let rows = $state(initial.rows);
	/** Holds the list of matches' height above the status bar, in px. */
	let resultsHeight = $state(Number(load(STORE.resultsHeight)) || 224);
	let statusBar = $state<HTMLElement>();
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
	$effect(() => save(STORE.resultsHeight, round(resultsHeight)));
	/** Gives where the pointer is in the main area, in % of its width or height. */
	const share = (e: PointerEvent, across: boolean) => {
		const r = mainEl.getBoundingClientRect();
		return across
			? ((e.clientY - r.top) / r.height) * 100
			: ((e.clientX - r.left) / r.width) * 100;
	};

	const TABS: { id: Tab; label: PlainKey | 'app.tabLabels' }[] = [
		{ id: 'data', label: 'app.tabData' },
		{ id: 'hints', label: 'common.hints' },
		{ id: 'css', label: 'app.tabCss' },
		{ id: 'labels', label: 'app.tabLabels' }
	];
	/** Names the tab's file beside the data. */
	const sidecarOf = (tab: Exclude<Tab, 'data'>): Sidecar =>
		tab === 'labels' ? labelsSidecar : tab;
	/** Names the Labels tab: which file it edits. */
	const labelsTabName = $derived(
		editsOwnLabels
			? t('app.tabLabelsAll')
			: t('app.tabLabels', { lang: labelsLang })
	);
	/** Counts how many hints apply; nothing when there are none. */
	function hintCount(of: object | undefined) {
		const n = of ? Object.keys(of).length : 0;
		return n ? String(n) : undefined;
	}
	const tabBadge = $derived<Record<Tab, string | undefined>>({
		data: error ? '!' : undefined,
		hints: hints.errors.length ? '!' : hintCount(hints.hints),
		css: appliedCss.trim() ? '•' : undefined,
		labels:
			editedLabels.errors.length || editedLabels.invalid
				? '!'
				: hintCount({
						...ownLabels,
						...Object.fromEntries(shared.map((s) => [s.field, s]))
					})
	});
</script>

<svelte:head><title>{onDisk.dirty ? '• ' : ''}Arbitrary UI</title></svelte:head>

{#snippet editorPane(pane: Editors, cls: string)}
	<section
		class="pane screen-only {cls}"
		aria-label={t('app.editors')}
	>
		<EditorTabs
			tabs={TABS.filter((tb) => !(madeFromFiles && tb.id === 'data')).map(
				(tb) => ({
					id: tb.id,
					label: tb.label === 'app.tabLabels' ? labelsTabName : t(tb.label),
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
								hints: hintsText,
								css,
								labels: labelsText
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
				{#if tab === 'hints'}
					<button
						class="icon-button reference"
						aria-pressed={hintReference}
						use:tooltip={t('app.hintReferenceTitle')}
						onclick={() => (hintReference = !hintReference)}
					>
						{t('app.hintReference')}
					</button>
				{/if}
				<!-- Monaco formats JSON only. -->
				{#if !(tab === 'data' && (textFormat !== 'json' || codeFile))}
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
					<MonacoEditor
						bind:this={pane.of.data}
						share="data"
						bind:value={text}
						{dark}
						look="{display.look} {fonts}"
						language={dataLanguage}
						onreveal={showInPreview}
						oncursor={(offset) =>
							(cursorPath = pathAt(text, offset, textFormat))}
					/>
				{:else if id === 'hints'}
					<div
						bind:this={hintsSplitEl}
						bind:clientWidth={hintsSplitWidth}
						class="hints-split"
						class:referenced={hintReference}
						class:stacked={referenceStacked}
						style:--reference="{referenceShare}%"
					>
						<div class="hints-editor">
							<MonacoEditor
								bind:this={pane.of.hints}
								share="hints"
								bind:value={hintsText}
								{dark}
								look="{display.look} {fonts}"
								uri={HINTS_URI}
								oncursor={(offset) => (hintsCursor = offset)}
							/>
							{#if !hintsText.trim()}
								<div class="placeholder">
									{`{
  "amount": { "format": "money", "currency": "EUR" },
  "$.orders[].internalId": { "hidden": true },
  "orders": { "columns": ["id", "customer", "amount"] }
}`}
								</div>
							{/if}
						</div>
						{#if hintReference}
							<Splitter
								bind:value={referenceShare}
								bind:dragging
								across={referenceStacked}
								min={MIN_SPLIT}
								max={100 - MIN_SPLIT}
								reset={40}
								step={2}
								at={referenceAt}
								label={t('app.resizeReference')}
								title={t('app.resizeSplitTitle')}
							/>
							<HintReference
								text={hintsText}
								offset={hintsCursor}
								format={settings.format}
								theme={settings.theme}
							/>
						{/if}
					</div>
				{:else if id === 'css'}
					<MonacoEditor
						bind:this={pane.of.css}
						share="css"
						bind:value={css}
						{dark}
						look="{display.look} {fonts}"
						language="css"
					/>
					{#if !css.trim()}
						<div class="placeholder">
							{`/* Scoped to the preview. Hooks: .au-table .au-th .au-td
   .au-chip .au-label .au-value .au-section, [data-key="…"] */
.au-td[data-key="amount"] { font-weight: 600; }`}
						</div>
					{/if}
				{:else}
					<div class="labels">
						{#if shared.length}<SharedLabels
								{shared}
								locale={format.locale}
							/>{/if}
						<div class="labels-editor">
							<MonacoEditor
								bind:this={pane.of.labels}
								share="labels"
								bind:value={
									() => labelsText,
									(v) => {
										if (editsOwnLabels) ownLabelsText = v;
										else labelsTexts = { ...labelsTexts, [labelsLang]: v };
									}
								}
								{dark}
								look="{display.look} {fonts}"
							/>
							{#if !labelsText.trim()}
								<div class="placeholder">
									{`{
  "amount": "${t('app.labelsSampleLabel')}",
  "status": { "label": "…", "values": { "paid": "…" } }
}`}
								</div>
							{/if}
						</div>
					</div>
				{/if}
			{/snippet}
		</EditorTabs>
	</section>
{/snippet}

<!-- How a folder shows (details, tree, icon sizes) and what it makes, in its table's toolbar. -->
{#snippet folderTools()}
	{#if folders.modesAt}
		{@const at = folders.modesAt}
		<div
			class="folder-modes"
			role="group"
			aria-label={t('app.folderMode')}
		>
			{#each FOLDER_MODES as mode (mode)}
				{@const { label, title } = FOLDER_MODE_LABELS[mode]()}
				<button
					id="folder-mode-{mode}"
					class="segment small-label"
					aria-pressed={at.mode === mode}
					aria-label={title}
					use:tooltip={title}
					onclick={() => folders.show(at.id, at.dir, mode)}
				>
					{label}
				</button>
			{/each}
			<!-- What its files make together: a click shows it here, Shift beside the table. -->
			{#each folders.togetherTypes as type (type)}
				{@const together = type.together!}
				{@const Icon = iconFor(together.icon)}
				<button
					class="segment small-label together-mode"
					aria-pressed={at.type === type}
					aria-label={together.label(folders.name(at.id))}
					use:tooltip={together.title()}
					onclick={(e) =>
						inBackground(folders.openTogether(at.id, at.dir, type, e.shiftKey))}
				>
					{#if Icon}<span
							class="mode-icon"
							aria-hidden="true"
						>
							<Icon />
						</span>{/if}
					{together.name?.() ?? ''}
				</button>
			{/each}
		</div>
		{#if folders.changeable}
			<button
				id="folder-new-file"
				class="{ICON_BUTTON} tool"
				aria-label={t('folders.newFile')}
				use:tooltip={t('folders.newFile')}
				onclick={() => inBackground(folders.create('file'))}
			>
				<IconFilePlus aria-hidden="true" />
			</button>
			<button
				id="folder-new-folder"
				class="{ICON_BUTTON} tool"
				aria-label={t('folders.newFolder')}
				use:tooltip={t('folders.newFolder')}
				onclick={() => inBackground(folders.create('folder'))}
			>
				<IconFolderPlus aria-hidden="true" />
			</button>
		{/if}
	{/if}
{/snippet}

{#snippet previewPane(first: boolean, cls: string)}
	<section
		class="pane {cls}"
		aria-label={t('app.preview')}
		data-slot={first ? shownPanes.indexOf('preview') : 1}
	>
		{#if first}
			{#if restoring}
				<!-- Says which folder it waits on; a few seconds in, the reader may go on without it. -->
				{@const folder = Object.values(ws.listing)[0]}
				<Banner
					tone="note"
					class="restoring"
				>
					<span class="au-loading">
						<span
							class="au-spinner"
							aria-hidden="true"
						></span>
						{folder
							? t('app.restoringFolder', {
									name: folder.name,
									count: folder.seen,
									n: formatCount(folder.seen, format.locale)
								})
							: t('app.restoring')}
					</span>
					{#if restoreSkippable}
						<button
							class="link skip-restore"
							use:tooltip={t('app.restoringSkipTitle')}
							onclick={() => (restoring = false)}
						>
							{t('app.restoringSkip')}
						</button>
					{/if}
				</Banner>
			{/if}
			<!-- While the last visit's file comes back, the text may be read before its name is known. -->
			{#if error && !restoring}
				<Banner
					tone="error"
					mono
				>
					{error}
				</Banner>
			{:else if duplicates}
				<DuplicateKeys
					{duplicates}
					locale={format.locale}
					onreveal={selectPathInEditor}
				/>
			{:else if csvProblems}
				<CsvWarnings
					problems={csvProblems}
					locale={format.locale}
					onreveal={(path, from) => selectPathInEditor(path, from, 'csv')}
				/>
			{:else if markdownAsText}
				<MarkdownAsText />
			{/if}
			{#if linkWaiting}
				<LinkedFileBar
					link={linkWaiting.link}
					problem={linkWaiting.problem}
					onaction={startInBackground(letLinkOpen)}
					ondismiss={() => (linkWaiting = undefined)}
				/>
			{/if}
			{#if onDisk.conflict}
				<Banner
					tone="warn"
					centred
				>
					{t('app.conflict')}
					{#snippet actions()}
						<button onclick={() => onDisk.takeConflict()}>
							{t('app.loadFromDisk')}
						</button>
						<button
							use:tooltip={t('app.keepMineTitle')}
							onclick={() => (onDisk.conflict = undefined)}
						>
							{t('app.keepMine')}
						</button>
					{/snippet}
				</Banner>
			{/if}
			{#if folders.modesAt && folders.failure}
				<Banner tone="warn">{folders.failure}</Banner>
			{/if}
			{#each folders.notices as notice (notice)}
				<Banner tone="note">{notice}</Banner>
			{/each}
			{#if ws.current && onDisk.gone}
				<Banner tone="warn">
					{t('app.goneFromDisk', { name: printedName })}
				</Banner>
			{:else if ws.current && onDisk.rereadFailed}
				<Banner tone="warn">
					{t('app.rereadFailed', {
						name: printedName,
						reason: onDisk.rereadFailed
					})}
				</Banner>
			{/if}
			{#if guessed.length}
				<EncodingNotice
					files={guessed}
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
			{#if skippedFiles.length}
				<Banner tone="warn">
					{#each skippedFiles as f (f.name)}
						{@const [before, after] = t('app.skippedFile', {
							name: '\u0000',
							error: f.error
						}).split('\u0000')}
						<!-- The name goes in as a marker, so it is bold wherever the language puts it. -->
						<div class="skipped">
							{before}
							<strong>{f.name}</strong>
							{after}
						</div>
					{/each}
					{#snippet actions()}
						<button onclick={() => (skippedFiles = [])}>
							{t('app.dismiss')}
						</button>
					{/snippet}
				</Banner>
			{/if}
			{#if schemaMade && schemaMade.of === exportName}
				<SchemaMadeBar
					made={schemaMade}
					locale={format.locale}
					onreveal={selectPathInEditor}
					ondismiss={() => (schemaMade = undefined)}
				/>
			{/if}
			{#if exampleChanged}
				<ExampleChangedBar onreset={resetExample} />
			{/if}
			{#if viewEdits.length && !keepsView}
				<SaveViewBar
					invalid={hints.invalid}
					onsave={() => (hintsText = editHints(hintsText, viewEdits))}
					onalways={() => (display.savesView = true)}
					ondiscard={() => previewRun++}
				/>
			{/if}
			{#if hints.errors.length}
				<Banner
					tone="warn"
					mono
				>
					{#each hints.errors.slice(0, 5) as e, i (i)}<div>
							{t('app.hintsError', { error: e })}
						</div>{/each}
					{#if hints.errors.length > 5}<div>
							{t('app.moreErrors', { count: hints.errors.length - 5 })}
						</div>{/if}
				</Banner>
			{/if}
			{#if editedLabels.errors.length || sidecarProblems.length}
				<Banner
					tone="warn"
					mono
				>
					{#each editedLabels.errors.slice(0, 5) as e, i (i)}<div>
							{'lang' in editedLabels
								? t('app.labelsError', { lang: editedLabels.lang, error: e })
								: t('app.labelsAllError', { error: e })}
						</div>{/each}
					{#each sidecarProblems.slice(0, 5) as p, i (i)}<div>
							{t('app.fileProblem', { file: p.name, error: p.error })}
						</div>{/each}
				</Banner>
			{/if}
		{/if}
		<!-- A size container, so a table can fill the pane's height (cqh) and scroll inside it. -->
		<!-- Backspace comes from what has focus inside: a folder table's row. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="preview-scroll"
			class:faded={error}
			onclickcapture={startInBackground(showInEditor)}
			onkeydown={upAFolder}
		>
			{#if first}
				<PrintedName name={printedName} />
			{/if}
			{#if hasValue}
				{@const shown = folders.onShow}
				<!-- Out into the pane's padding, so a theme's background fills the pane;
			     the content stays where the padding puts it. -->
				{#key previewRun}<Preview
						value={parsed}
						actionTiles={shown?.id === HOME_FOLDER ? isHomeTile : undefined}
						tableTools={first
						&& shown
						&& folders.modesAt
						&& folders.modesAt.id !== HOME_FOLDER
							? folderTools
							: undefined}
						onviewedits={(e) => (viewEdits = e)}
						openLink={shown
							? // A row's name opens by its commands (Enter, Shift+Enter); a click they don't take (Ctrl) opens nothing.
								() => ({ failed: true })
							: openLinkedFile}
						rowCommands={folders.rowCommands}
						pickedCommands={folders.pickedCommands}
						groupCommands={folders.groupCommands}
						atHeading={linkedHeading}
						hints={settings.hints}
						format={settings.format}
						paging={settings.paging}
						theme={settings.theme}
						css={settings.css}
						{reveal}
						schemaHints={settings.schemaHints}
						schema={settings.schema}
						schemaFiles={settings.schemaFiles}
						source={parsedSource}
						text={parsedText}
						markPaths
						log={textFormat === 'log'}
						ownSearch={false}
						{webMedia}
						localFile={shown
							? (path) => folders.inShownFolder(shown, path)
							: async (path) =>
									opened.find((f) => f.name === path)?.file
									?? (await ws.fileBeside(path))
									?? (await exampleFile(besideExample, path))}
						class="preview-fill"
					/>{/key}
			{:else}
				<p class="empty">
					{t('app.empty')}
				</p>
			{/if}
		</div>
	</section>
{/snippet}

<svelte:window
	onkeydown={(e) => {
		// Alt+R: the splitter, whose arrows size the panes or dock one at a side. By the key's place,
		// so it holds on every keyboard layout.
		if (
			e.altKey
			&& !e.ctrlKey
			&& !e.metaKey
			&& !e.shiftKey
			&& e.code === 'KeyR'
			&& focusSplitter()
		) {
			e.preventDefault();
			return;
		}
		if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
		const key = e.key.toLowerCase();
		if (key === 's' && ws.current) {
			e.preventDefault();
			inBackground(onDisk.save());
		}
		// Ctrl+F: the status bar's find, but in the editor (its own find, over the file's text) and in
		// the status bar's box itself (the browser's find, for the words around the values).
		if (key === 'f' && findable && findInput) {
			const focused = document.activeElement;
			if (focused === findInput || focused?.closest('.monaco-editor')) return;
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
	{#if frozeLast}
		{@const time = frozeLast.at.slice(11, 19)}
		{@const action = frozeLast.crumbs.at(-1)?.what ?? t('app.frozeNoAction')}
		<div
			class="au-freeze-report banner warn screen-only freeze"
			role="alert"
		>
			<span class="freeze-text">
				{frozeLast.recoveredAfterMs === undefined
					? t('app.frozeNever', { time, action })
					: t('app.frozeRecovered', {
							time,
							seconds: Math.round(frozeLast.recoveredAfterMs / 1000),
							action
						})}
			</span>
			<button
				class="freeze-action framed"
				onclick={(e) => {
					copyText(reportText(frozeLast!), e.currentTarget);
				}}
			>
				{t('app.copyReport')}
			</button>
			<button
				class="freeze-action"
				onclick={() => (frozeLast = undefined)}
			>
				{t('app.dismiss')}
			</button>
		</div>
	{/if}
	<header class="header screen-only">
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
				<Logo class="logo" />Arbitrary UI
			</a>
		</h1>
		{#if folders.trail.length}
			<nav
				id="trail"
				class="trail"
				aria-label={t('app.folderPath')}
			>
				<ol>
					{#each folders.trail as step, i (i)}
						<li>
							{#if step.folder}
								{@const to = step.folder}
								<button
									class="link"
									onclick={() => folders.show(to.id, to.dir)}
								>
									{step.name}
								</button>
							{:else}
								<span
									aria-current="page"
									use:tooltip={ws.current?.path}
								>
									{step.name}
								</span>
							{/if}
						</li>
					{/each}
				</ol>
			</nav>
		{:else if shownName}
			<span
				class="file-name"
				use:tooltip={ws.current?.path}
			>
				{shownName}
			</span>
		{/if}
		{#if dataShown && cursorPath?.length}
			{@const at = pathPattern(cursorPath)}
			{@const named =
				parsed instanceof MarkdownDoc
					? markdownPlaceName(parsed, cursorPath, (p) =>
							typeof p === 'number'
								? t('find.item', { n: formatCount(p + 1, format.locale) })
								: p
						)
					: undefined}
			<button
				class="icon-button cursor-path"
				class:named
				use:tooltip={named
					? t('app.cursorSectionTitle', { path: at })
					: t('app.cursorPathTitle')}
				onclick={(e) => {
					copyText(at, e.currentTarget);
				}}
			>
				{named ?? at}
			</button>
		{/if}

		<!-- No accept list: iOS greys out every file whose extension it has no type for (.jsonl,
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
			<DisplaySettingsMenu
				settings={display}
				addedLanguages={Object.keys(ws.catalogs)}
				savesView
				class="form-control header-button"
			>
				{#snippet hostSettings()}
					<label
						class="field small-label"
						use:tooltip={t('app.fileClickTitle')}
					>
						{t('app.fileClick')}
						<select
							id="file-click"
							bind:value={folders.fileClick}
							class="form-control"
						>
							<option value="beside">{t('app.fileClickBeside')}</option>
							<option value="open">{t('app.fileClickOpen')}</option>
						</select>
					</label>
				{/snippet}
			</DisplaySettingsMenu>
			<ExportMenu
				can={{ fields: canExportFields, schema: canExportSchema }}
				disabled={!hasValue || exporting || !!folders.onShow}
				onexport={exportNow}
			/>
			<!-- A document made from files shows only as a preview: no panes to arrange. -->
			<LayoutMenu
				bind:panes
				bind:stackedChoice
				{stacked}
				folder={!!folders.onShow}
				shown={shownPanes}
				hidden={madeFromFiles}
			/>
		</div>
	</header>

	<div
		class="body"
		class:dragging
	>
		<main
			bind:this={mainEl}
			style:--split="{split}%"
			style:--rows="{rows}%"
			class="main {grid}"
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
					reset={50}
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
				{#if pane === 'detail' && folders.peeking}
					{@const peeking = folders.peeking}
					<section
						class="pane screen-only detail-pane {SLOT[i]}"
						aria-label={peeking.doc.name}
						data-slot={i}
					>
						<div class="folder-bar">
							<span class="detail-name">{peeking.doc.name}</span>
							<span class="detail-tools">
								<button
									id="detail-open"
									class="segment small-label"
									onclick={() => {
										// Taken before the pane goes: `peeking` goes with it.
										const { open } = peeking;
										folders.closePeek();
										open();
									}}
								>
									{t('app.detailOpen')}
								</button>
								<button
									id="detail-close"
									class="icon-button"
									use:tooltip={t('app.detailClose')}
									onclick={() => folders.closePeek()}
								>
									<IconX aria-hidden="true" />
									<span class="sr-only">{t('app.detailClose')}</span>
								</button>
							</span>
						</div>
						<div class="preview-scroll">
							{#key peeking.doc}
								<Viewer
									doc={peeking.doc}
									host={peeking.host}
									reveal={peekReveal}
									ownSearch={false}
									onread={(v, src) => peekFind.setDocument(v, src)}
								/>
							{/key}
						</div>
					</section>
				{:else if pane === 'detail'}
					<section
						class="pane screen-only detail-pane detail-empty {SLOT[i]}"
						aria-label={t('app.paneClickedFile')}
						data-slot={i}
					>
						<EmptyPane>
							{t('app.detailEmpty', { click: folders.fileClick })}
						</EmptyPane>
					</section>
				{:else if pane === 'outline'}
					<section
						class="pane screen-only {SLOT[i]}"
						class:faded={error}
						aria-label={t('app.paneOutline')}
						bind:this={outlinePane}
						data-slot={i}
						onclickcapture={startInBackground(showInEditor)}
					>
						{#if hasValue}
							<Outline
								value={parsed}
								{reveal}
								{spellings}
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
						class:faded={error}
						aria-label={t('app.paneStructure')}
						data-slot={i}
					>
						{#if hasValue}
							<StructureView
								value={parsed}
								{find}
								locale={format.locale}
							/>
						{:else}
							<p class="empty padded">{t('app.empty')}</p>
						{/if}
					</section>
				{/if}
			{/each}
		</main>
	</div>
	<!-- The search sits in the status bar under the panes it searches, its matches in a panel just
	     above: nothing over the data, and the list as wide as the window. -->
	<div
		class="bottom screen-only"
		role="search"
		onfocusin={() => (findListOpen = true)}
		oninput={() => (findListOpen = true)}
	>
		{#if findListOpen && finding.found?.hits.length}
			<Splitter
				bind:value={resultsHeight}
				bind:dragging
				across
				min={96}
				max={640}
				reset={224}
				step={16}
				at={(e) =>
					(statusBar?.getBoundingClientRect().top ?? innerHeight) - e.clientY}
				label={t('app.resizeResults')}
				title={t('app.resizeSplitTitle')}
			/>
			<div
				class="au-find-panel results"
				style:max-height="min({resultsHeight}px, 50dvh)"
			>
				<FindResults
					find={finding}
					id={findResults}
					words={finding === peekFind && folders.peeking
						? folders.peeking.doc
						: settings}
					rows
				/>
				<button
					class="icon-button hide-results"
					onclick={() => (findListOpen = false)}
					aria-label={t('find.hideResults')}
					use:tooltip={t('find.hideResultsTitle')}
				>
					<IconX aria-hidden="true" />
				</button>
			</div>
		{/if}
		<footer
			bind:this={statusBar}
			class="au-status-bar status-bar"
		>
			<div class="au-status-find find">
				<FindBox
					bind:query={finding.query}
					bind:regex={finding.regex}
					bind:input={findInput}
					label={findingName
						? t('find.placeholderIn', { name: findingName })
						: t('find.placeholder')}
					status={finding.status((n) => formatCount(n, format.locale))}
					busy={finding.searching}
					onstop={() => finding.stopSearch()}
					problem={finding.problem}
					canStep={!!finding.found?.paths.length}
					onstep={(by) => {
						findListOpen = true;
						finding.step(by);
					}}
					onescape={() => {
						if (findListOpen && finding.found?.hits.length)
							findListOpen = false;
						else finding.query = '';
					}}
					ondown={() => {
						findListOpen = true;
						// Into the list, as a menu's arrow does.
						document
							.getElementById(findResults)
							?.querySelector<HTMLElement>('.au-find-current, .au-find-hit')
							?.focus();
					}}
					controls={findListOpen && finding.found?.hits.length
						? findResults
						: undefined}
					disabled={!findable}
				/>
			</div>
			{#each statusBarItems() as Item, i (i)}<Item />{/each}
			<ChangelogButton entries={changelog} />
		</footer>
	</div>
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

		.freeze {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.freeze-text {
			min-width: 0;
			flex: 1;
		}
		.freeze-action {
			padding: 0.125rem 0.5rem;
			border-radius: var(--radius-sm);
			&.framed {
				border: 1px solid var(--color-warn-line);
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-warn-tint);
				}
			}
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
		.file-name,
		.cursor-path {
			display: none;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			@media (width >= 80rem) {
				display: inline;
			}
		}
		.file-name {
			color: var(--color-muted);
		}
		.cursor-path {
			min-width: 0;
			padding: 0 0.25rem;
			/* A markdown document's place, by its headings. */
			&.named {
				font-family: var(--font-sans);
			}
		}

		/* The status bar and the list of matches above it, across the window under the panes. */
		.bottom {
			display: flex;
			flex-direction: column;
			flex-shrink: 0;
		}
		.status-bar {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			padding: 0.25rem 0.625rem;
			border-top: 1px solid var(--color-line);
			background-color: var(--color-surface);
			@media (width >= 40rem) {
				padding-inline: 1rem;
			}
		}
		.find {
			width: 100%;
			@media (width >= 40rem) {
				width: 24rem;
			}
		}
		.results {
			position: relative;
			display: flex;
			min-height: 0;
			flex-direction: column;
			border-top: 1px solid var(--color-line);
			background-color: var(--color-surface);
		}
		.results > :global(ul) {
			flex: 1;
			padding-right: 2.5rem;
			/* At its end, the wheel stops here rather than scrolling what's around. */
			overscroll-behavior: contain;
		}
		.hide-results {
			position: absolute;
			top: 0.25rem;
			right: 0.5rem;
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
		.tools :global(.header-button) {
			font-weight: 500;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.folder-bar {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 0.5rem;
			padding: 0.375rem 0.75rem;
			border-bottom: 1px solid var(--color-line);
		}
		.detail-pane {
			display: flex;
			flex-direction: column;
			min-height: 0;
		}
		.detail-name {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: var(--text-sm);
		}
		.detail-tools {
			display: flex;
			flex-shrink: 0;
			align-items: center;
			gap: 0.25rem;
		}
		.together-mode {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
			& :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		/* Where what shows sits, in the top bar: the folders first, each a click from showing. */
		.trail {
			min-width: 0;
			overflow: hidden;
			& ol {
				display: flex;
				align-items: center;
				min-width: 0;
			}
			/* The folders give way first, so what shows keeps its name longest. */
			& li {
				display: flex;
				flex-shrink: 4;
				min-width: 0;
				white-space: nowrap;
				&:last-child {
					flex-shrink: 1;
				}
			}
			& li + li::before {
				content: '›';
				padding-inline: 0.375rem;
				color: var(--color-muted);
			}
			& .link,
			& [aria-current] {
				overflow: hidden;
				text-overflow: ellipsis;
			}
			& .link {
				color: var(--color-muted);
			}
		}
		.folder-modes {
			display: flex;
			flex-shrink: 0;
		}
		/* Buttons in a row drawn as one control: here and in LayoutMenu. */
		/* What's restoring, and the way on without it at the end of the strip. */
		.app :global(.restoring) {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			& > .au-loading {
				flex: 1;
				min-width: 0;
			}
			& > .skip-restore {
				flex-shrink: 0;
				font-weight: 500;
			}
		}
		.app :global {
			/* Framed as the viewer's controls are (controls.css), so a theme's frame and shadow reach
			   it: the frame on each button, overlapping its neighbour's, the shadow under the row. */
			:has(> .segment):not(:has(> :not(.segment))) {
				box-shadow: var(--control-shadow, none);
			}
			/* A segment alone among other things (the clicked file's Open, beside its close): its own. */
			:has(> :not(.segment)) > .segment:only-of-type {
				box-shadow: var(--control-shadow, none);
			}
			.segment {
				margin-left: calc(-1 * var(--control-border-width, 1px));
				padding: 0.25rem 0.625rem;
				border: var(--control-border-width, 1px) solid
					var(--control-border-color, var(--color-line));
				background-color: var(--color-surface);
				color: var(--color-ink-soft);
				&:first-child {
					margin-left: 0;
					border-top-left-radius: var(--radius-md);
					border-bottom-left-radius: var(--radius-md);
				}
				&:last-child {
					border-top-right-radius: var(--radius-md);
					border-bottom-right-radius: var(--radius-md);
				}
				&[aria-pressed='true'] {
					background-color: var(--control-on-background, var(--color-ink));
					color: var(--control-on-color, var(--color-surface));
				}
				/* Over its neighbours, which overlap its edges: the focus ring shows whole. */
				&:focus-visible {
					position: relative;
					z-index: 1;
				}
				@media (hover: hover) {
					&:not([aria-pressed='true']):hover {
						background-color: var(--color-subtle);
					}
				}
			}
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
		/* The reference beside the hints where the pane is wide, under them where it isn't. */
		.hints-split {
			display: grid;
			grid-template-rows: 100%;
			height: 100%;
			&.referenced {
				grid-template-columns: minmax(0, 1fr) auto minmax(0, var(--reference));
			}
			&.referenced.stacked {
				grid-template-rows: minmax(0, 1fr) auto minmax(0, var(--reference));
				grid-template-columns: minmax(0, 1fr);
			}
		}
		.hints-editor {
			position: relative;
			min-width: 0;
			min-height: 0;
		}
		.placeholder {
			pointer-events: none;
			position: absolute;
			top: 0;
			right: 0;
			left: 3.5rem;
			padding: 0.25rem;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: 1.25rem;
			white-space: pre;
			color: var(--color-muted);
		}
		.labels {
			display: flex;
			height: 100%;
			flex-direction: column;
		}
		.labels-editor {
			position: relative;
			min-height: 0;
			flex: 1;
		}

		.preview-scroll {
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
		.preview-scroll :global(.preview-fill) {
			min-height: calc(100% + 1rem);
			margin: -0.5rem -0.625rem;
			padding: 0.5rem 0.625rem;
			@media (width >= 48rem) {
				margin-inline: -1rem;
				padding-inline: 1rem;
			}
		}
		.skipped {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
</style>
