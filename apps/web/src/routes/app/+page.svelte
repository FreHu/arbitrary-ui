<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	import { isCodeFile } from '@arbitrary-ui/core/infer/wire';
	import type { EditorLanguage } from '#web/editor/languages.ts';
	import { exampleFile } from '#web/example-files.ts';
	import { HOME_FOLDER } from './folder-view';
	import { isHomeTile } from './home';
	import PrintedName from '@arbitrary-ui/viewer/render/PrintedName.svelte';
	import MonacoEditor from '#web/editor/MonacoEditor.svelte';
	import EditorTabs from './EditorTabs.svelte';
	import FreezeReport from './FreezeReport.svelte';
	import StatusBar from './StatusBar.svelte';
	import FolderTools from './FolderTools.svelte';
	import ClickedFileBar from './ClickedFileBar.svelte';
	import HeaderName from './HeaderName.svelte';
	import CursorPlace from './CursorPlace.svelte';
	import HintsPane from './HintsPane.svelte';
	import EditorPlaceholder from './EditorPlaceholder.svelte';
	import RestoringBanner from './RestoringBanner.svelte';
	import DiskNotices from './DiskNotices.svelte';
	import SkippedFiles from './SkippedFiles.svelte';
	import SidecarProblems from './SidecarProblems.svelte';
	import ExportMenu from './ExportMenu.svelte';
	import LayoutMenu from './LayoutMenu.svelte';
	import { FileOnDisk } from './file-on-disk.svelte.ts';
	import { ParsedText } from './parsed-text.svelte.ts';
	import { ShownDoc } from './shown-doc.svelte.ts';
	import { visitStart } from './visit-start.ts';
	import { filesToShow, type Content } from './files-to-show.ts';
	import { followLink } from './follow-link.ts';
	import { LabelsFiles } from './labels-files.svelte.ts';
	import { Exporting } from './exporting.svelte.ts';
	import { syncAddress } from './address-sync.svelte.ts';
	import { WaitingLink } from './waiting-link.svelte.ts';
	import { glider } from './glide.ts';
	import { heldModifier, typingIn } from './shortcuts.ts';
	import { Folders } from './folders.svelte.ts';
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
		parseHints,
		sameHints,
		type Path
	} from '@arbitrary-ui/core/infer/hints';
	import {
		editHints,
		type HintEdit
	} from '@arbitrary-ui/core/infer/hints-edit';
	import {
		resolvedLanguage,
		type PlainKey
	} from '@arbitrary-ui/core/i18n/index';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { extensionOf } from '@arbitrary-ui/core/input/file-name';
	import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
	import { sidecarHints } from '@arbitrary-ui/core/input/sidecar-hints';
	import { exampleFromLink, exampleLink } from '@arbitrary-ui/core/examples';
	import { resolve } from '$app/paths';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
	import {
		locate,
		pathAt,
		type TextFormat,
		type TextRange
	} from '@arbitrary-ui/core/infer/locate';
	import DuplicateKeys from '@arbitrary-ui/viewer/render/DuplicateKeys.svelte';
	import CsvWarnings from '@arbitrary-ui/viewer/render/CsvWarnings.svelte';
	import MarkdownAsText from '@arbitrary-ui/viewer/render/MarkdownAsText.svelte';
	import { altClickedValue, withComments } from '@arbitrary-ui/viewer/source';
	import type { Reveal } from '@arbitrary-ui/viewer/render/context';
	import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
	import {
		readAs,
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
	import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
	import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import { toast } from '@arbitrary-ui/viewer/render/toast';
	import { sayUnhandledFailures } from '#web/say-unhandled.ts';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
	import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
	import SettingsPage from './SettingsPage.svelte';
	import Outline from '@arbitrary-ui/viewer/render/Outline.svelte';
	import StructureView from '@arbitrary-ui/viewer/render/StructureView.svelte';
	import { formatList } from '@arbitrary-ui/core/i18n/intl';
	import { DocumentFind } from '@arbitrary-ui/viewer/render/document-find.svelte.ts';
	import SaveViewBar from '@arbitrary-ui/viewer/render/SaveViewBar.svelte';
	import ExampleChangedBar from './ExampleChangedBar.svelte';
	import Banner from './Banner.svelte';
	import EmptyPane from './EmptyPane.svelte';
	import EncodingNotice from './EncodingNotice.svelte';
	import SharedLabels from './SharedLabels.svelte';
	import Splitter from '@arbitrary-ui/viewer/render/Splitter.svelte';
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
		withPane,
		docked,
		initialLayout,
		storedLayout,
		type Pane
	} from './pane-layout.ts';
	import { keepLayout } from './keep-layout.svelte.ts';
	import { type Address, readAddress, type FolderFile } from './address.ts';
	import LinkedFileBar from './LinkedFileBar.svelte';

	// Loads the app's examples and the shipped plugins'.
	const pluginExamples = Object.values(shippedExamples).flat();
	const allExamples = examples(pluginExamples);
	const groups = exampleGroups(pluginExamples);

	/** Names a pane as shown: the reader's kinds, or a file looked at beside a folder's table. */
	type ShownPane = Pane | 'detail';
	/** Lists the editor's tabs: the data, and the files beside it. */
	const TAB_IDS = ['data', 'hints', 'css', 'labels', 'schema'] as const;
	type Tab = (typeof TAB_IDS)[number];
	/** Holds an editor pane: the tab it shows and its editors, one per tab. */
	class Editors {
		tab = $state<Tab>('data');
		of: Partial<Record<Tab, MonacoEditor>> = $state({});
		constructor(tab: Tab) {
			this.tab = tab;
		}
	}
	onMount(sayUnhandledFailures);

	const STORE = {
		text: 'arbitrary-ui:text',
		hints: 'arbitrary-ui:hints',
		css: 'arbitrary-ui:css',
		tab2: 'arbitrary-ui:tab-2',
		example: 'arbitrary-ui:example',
		split: 'arbitrary-ui:split',
		tab: 'arbitrary-ui:tab',
		current: 'arbitrary-ui:current',
		hintReference: 'arbitrary-ui:hint-reference'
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
	/** Holds what the editor's text reads as. */
	const parsed = new ParsedText();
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
	const editors = new Editors(oneOf<Tab>(load(STORE.tab), TAB_IDS, 'data'));
	/** Holds the second editor pane, when both panes are editors. */
	const editors2 = new Editors(
		oneOf<Tab>(
			load(STORE.tab2),
			TAB_IDS,
			editors.tab === 'data' ? 'hints' : 'data'
		)
	);
	/** Holds the picked example's own hints, to tell the reader's changes from them and to reset to. */
	let exampleHints = $state<string>();
	/** Names where an example's hints, as this browser changed them, are kept: they come back with it. */
	const exampleHintsKey = (id: string) => `arbitrary-ui:example-hints:${id}`;

	/** Remembers the last text put in the editor whole, by opening an example or a file rather than typing. */
	let arrived: string | undefined;
	/** Holds the hints that came with it: they apply as it shows, not after the typing pause. */
	let arrivedHints: string | undefined;
	/** Holds the data's JSON Schema, from beside it (see schemaHints). */
	let schemaText = $state('');
	/** Holds the files its `$ref`s reach, by path from its folder. */
	let schemaRefFiles = $state.raw<Record<string, string>>({});
	/** Holds the labels files beside what's open, and which one the Labels tab edits. */
	const labels = new LabelsFiles(
		() => language,
		() => fieldNamesOf(parsed.value),
		(sidecar, src) => inBackground(onDisk.saveBeside(sidecar, src))
	);

	/**
	 * Returns an example's text as the editor will hold it: without a byte-order mark (a spreadsheet's CSV
	 * starts with one), which the editor drops, so the example would read as edited away.
	 */
	const editorText = (s: string) => s.replace(/^\uFEFF/, '');

	/** Puts `c` in the editors whole: what isn't in it is empty, not left from before. */
	function showContent(c: Content) {
		arrived = c.text;
		text = c.text;
		hintsText = c.hints ?? '';
		arrivedHints = hintsText;
		css = c.css ?? '';
		labels.show(c);
		schemaText = c.schema ?? '';
		schemaRefFiles = c.schemaFiles ?? {};
	}

	/**
	 * Forgets what belonged to the document shown before something else opens: its files, example,
	 * name, and the banners about them. Leaves `ws.current` to the caller, as `ws.load` sets it.
	 */
	function forgetShown() {
		shown.forget();
		onDisk.forget();
		folders.leave();
		folders.failure = undefined;
	}

	function apply(l: LoadedExample) {
		shown.comparison = l.files && {
			files: l.files,
			text: l.text,
			hints: l.hints
		};
		shown.guessed = [];
		const body = editorText(l.text);
		shown.loadedText = body;
		showContent({ ...l, text: body });
		exampleHints = l.hints;
		hintsText =
			(shown.exampleId && load(exampleHintsKey(shown.exampleId))) || l.hints;
		arrivedHints = hintsText;
		shown.documentHints = l.documentHints;
	}

	if (start.example && start.loadsExample) {
		loadExample(start.example).then(
			(l) => {
				// A file from disk opened meanwhile, from the last visit, or the extension handed one over.
				if (ws.current || start.handedOff) return;
				if (start.text === null) apply(l);
				else {
					shown.loadedText = editorText(l.text);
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
	/** Holds a link's file in a folder that couldn't open yet, until the reader opens something else. */
	const linkWait = new WaitingLink(ws, openDoc, () =>
		JSON.stringify([ws.current ?? null, shown.exampleId, shown.opened.length])
	);

	async function pickExample(id: string) {
		const e = allExamples.find((x) => x.id === id);
		if (!e) return;
		ws.current = undefined;
		forgetShown();
		shown.exampleId = id;
		shown.besideExample = e;
		try {
			const l = await loadExample(e);
			if (shown.exampleId === id) apply(l);
		} catch {
			toast(t('app.exampleLoadFailed'), undefined, { tone: 'error' });
		}
	}

	let dropping = $state(false);
	let fileInput: HTMLInputElement;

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
	function showFiles(
		read: ReadFile[],
		unreadable: SkippedFile[] = [],
		folder?: string
	) {
		const s = filesToShow(read, unreadable, folder);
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
		// One file read from its bytes shows as its value and keeps what it states; files compared
		// together don't.
		if (read.length === 1) shown.readFromBytes(read[0]);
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
			showListing: (rows, hints, name) => {
				ws.current = undefined;
				forgetShown();
				shown.openedName = name;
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
				shown.exampleId = id;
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
		if (a.settings) return folders.showSettings();
		const e = a.example && exampleFromLink(allExamples, a.example);
		if (e) {
			shown.exampleId = e.id;
			await pickExample(e.id);
			return;
		}
		if (a.inFolder) {
			await linkWait.open(a.inFolder);
			return;
		}
		if (a.place && (await folders.showPlace(a.place))) return;
		folders.showHome();
	}

	const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

	/** Source code shows as its text: the editor neither colours it as data nor formats it as JSON. */
	const codeFile = $derived(!!shown.dataName && isCodeFile(shown.dataName));
	/** Picks what the data editor colours the text as. */
	const dataLanguage = $derived.by((): EditorLanguage => {
		if (codeFile) {
			const ext = shown.dataName && extensionOf(shown.dataName);
			return ext === 'css' || ext === 'sql' ? ext : 'plaintext';
		}
		return parsed.format === 'json'
			|| parsed.format === 'yaml'
			|| parsed.format === 'xml'
			|| parsed.format === 'markdown'
			? parsed.format
			: 'plaintext';
	});

	/** Shows `value` with `hints` as the document, the editor's text left empty: a folder's table. */
	function showValue(value: unknown, hints: string) {
		shown.fromBytes = { text: '', value };
		applyHints(hints);
		parse(text);
	}
	/** A pane on a document made from files shows Hints for Data; its choice comes back after. */
	const tabOf = (pane: Editors): Tab =>
		madeFromFiles && pane.tab === 'data' ? 'hints' : pane.tab;

	/** Reads `src` as the document; a long markdown text checked first reads the editor's text by then. */
	function parse(src: string) {
		parsed.read(src, shown.dataName, shown.fromBytes, () => parse(text));
	}

	/**
	 * Goes up a folder on Backspace while a folder's table shows, as a file manager does; not while
	 * typing (the table's search, a filter).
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
		const hit = altClickedValue(e, text, parsed.format);
		if (!hit) return;
		e.preventDefault();
		e.stopPropagation();
		const fromStructure = !!(e.target as Element).closest('.au-structure');
		if (fromStructure) revealPath(hit.path);
		else pointStructureAt(hit.path);
		// The structure beside the preview or outline: the two answer each other, and the editor
		// opens only where it shows already, not over the pane that just followed.
		const followed = fromStructure
			? shownPanes.includes('preview') || shownPanes.includes('outline')
			: shownPanes.includes('structure');
		if (hit.range && (shownPanes.includes('editor') || !followed))
			await selectInEditor(hit.range, e.currentTarget as Element);
	}

	/** Selects `range` in the data editor, opening it beside the pane `from` sits in if it's hidden. */
	async function selectInEditor(range: TextRange, from: Element) {
		if (madeFromFiles) return;
		const slot = from.closest<HTMLElement>('[data-slot]')?.dataset.slot;
		panes = withPane(
			panes,
			'editor',
			slot === undefined ? undefined : Number(slot)
		);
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
		format: TextFormat = parsed.format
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
	const revealPath = (path: Path) => {
		reveal = { path, seq: untrack(() => reveal?.seq ?? 0) + 1 };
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
		const v = parsed.value;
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
			: (folders.trail.at(-1)?.name ?? shown.shownName)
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
	/** Holds the status bar's find box, for Ctrl+F to go to. */
	let findInput = $state<HTMLInputElement>();
	/** Holds where the data editor's cursor rests, as a path into the data, for the header. */
	let cursorPath = $state<Path>();
	/** Holds whether the hints reference beside the Hints tab is shown, as the reader last left it. */
	let hintReference = $state(load(STORE.hintReference) === 'on');
	$effect(() => {
		if (hintReference) save(STORE.hintReference, 'on');
		else remove(STORE.hintReference);
	});
	$effect(() => {
		void shown.shownName;
		cursorPath = undefined;
	});
	function showInPreview(offset: number) {
		// The outline follows the cursor as well as the preview does.
		if (!panes.includes('outline')) panes = withPane(panes, 'preview');
		revealPath(pathAt(text, offset, parsed.format));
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
			const id = untrack(() => shown.exampleId);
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
	// Beside an open file only once it parses, as the hints: half-typed JSON there would break its reader.
	debounced(
		() => schemaText,
		200,
		(src) => {
			if (untrack(() => schemaParses))
				inBackground(onDisk.saveBeside('schema', src));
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
		(!!shown.exampleId || !!folders.onShow || display.savesView)
			&& !hints.invalid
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
		!!shown.exampleId
			&& exampleHints !== undefined
			&& !sameHints(hintsText, exampleHints)
	);
	function resetExample() {
		if (exampleHints === undefined) return;
		hintsText = exampleHints;
		remove(exampleHintsKey(shown.exampleId));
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
	// The address names the example, the file in a remembered folder or the folder shown (text
	// pasted or files opened once have none), and the layout.
	syncAddress({
		ready: () => !restoring,
		shown: () => {
			const e = allExamples.find((x) => x.id === shown.exampleId);
			return {
				settings: folders.settingsOpen,
				example: linkWait.waiting || !e ? undefined : exampleLink(e),
				inFolder: linkWait.waiting?.link ?? shownInFolder,
				place: folders.place,
				panes,
				stacked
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

	const theme = $derived(display.theme);
	const dark = $derived(display.dark);
	const fonts = $derived(display.fonts);
	const webMedia = display.webMedia;
	const format = $derived(display.format);
	/** Holds the reader's language: the picked locale, else the browser's. */
	const language = $derived(display.language);
	/** Combines the hints with every labels file's wording in the reader's language, and the schema's beneath. */
	const fromSidecars = $derived(
		sidecarHints({
			hints: hints.hints,
			labels: labels.byLanguage,
			ownLabels: labels.ownText,
			folderLabels: labels.folderTexts,
			schema: schemaText,
			schemaFiles: schemaRefFiles,
			language,
			names: {
				data: shown.currentName ?? 'data.json',
				folderLabels: labels.folderNames
			}
		})
	);
	/** Lists what the files beside the data say wrong, but the labels file being edited: its errors show apart. */
	const sidecarProblems = $derived.by(() => {
		const names = sidecarNames(shown.currentName ?? 'data.json');
		const edited = labels.editsOwn
			? names.ownLabels
			: names.labels(labels.lang);
		return [
			...shown.comparedProblems,
			...fromSidecars.problems.filter((p) => p.name !== edited)
		];
	});
	const shownHints = $derived(fromSidecars.hints);
	/** Holds what goes under the reader's hints: the schema's, and a YAML file's comments as descriptions. */
	const underHints = $derived(
		withComments(parsed.comments, fromSidecars.schemaHints, shown.documentHints)
	);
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
	/** Holds the data's file name, for what only a name says (markdown) and for naming a copy. */
	const exportName = $derived(
		shown.dataName ?? `${shown.docName}.${parsed.format}`
	);
	/** Exports what shows, as it is when an export starts. */
	const exporting = new Exporting(
		ws,
		() => ({
			work: {
				name: exportName,
				text,
				value: parsed.value,
				hints: shownHints,
				hintsText,
				css,
				schema: schemaText,
				schemaFiles: schemaRefFiles,
				labels: labels.byLanguage,
				ownLabels: labels.ownText,
				folderLabels: labels.folderTexts
			},
			title: pageTitle(shownHints, shown.docName),
			printedName: shown.printedName,
			settings,
			format: parsed.format,
			error: parsed.error,
			underHints,
			comparison: shown.comparison
		}),
		(schema) => {
			schemaText = schema;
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
	let split = $state(Number(load(STORE.split)) || 50);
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

	const TABS: { id: Tab; label: PlainKey | 'app.tabLabels' }[] = [
		{ id: 'data', label: 'app.tabData' },
		{ id: 'hints', label: 'common.hints' },
		{ id: 'css', label: 'app.tabCss' },
		{ id: 'labels', label: 'app.tabLabels' },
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
	const sidecarOf = (tab: Exclude<Tab, 'data'>): Sidecar =>
		tab === 'labels' ? labels.sidecar : tab;
	/** Names the Labels tab: which file it edits. */
	const labelsTabName = $derived(
		labels.editsOwn
			? t('app.tabLabelsAll')
			: t('app.tabLabels', { lang: labels.lang })
	);
	/** Counts how many hints apply; nothing when there are none. */
	function hintCount(of: object | undefined) {
		const n = of ? Object.keys(of).length : 0;
		return n ? String(n) : undefined;
	}
	const tabBadge = $derived<Record<Tab, string | undefined>>({
		data: parsed.error ? '!' : undefined,
		hints: hints.errors.length ? '!' : hintCount(hints.hints),
		css: appliedCss.trim() ? '•' : undefined,
		labels:
			labels.edited.errors.length || labels.edited.invalid
				? '!'
				: hintCount({
						...labels.own,
						...Object.fromEntries(labels.shared.map((s) => [s.field, s]))
					}),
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
								labels: labels.text,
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
				<!-- Empty, the tab offers the same in its own middle. -->
				{#if tab === 'schema' && schemaText.trim()}
					<button
						class="file-action small-label"
						disabled={!exporting.canSchema}
						use:tooltip={t('app.makeSchemaTitle')}
						onclick={() => exporting.makeSchemaInTab()}
					>
						{t('app.makeSchema')}
					</button>
				{/if}
				<!-- Monaco formats JSON only. -->
				{#if !(tab === 'data' && (parsed.format !== 'json' || codeFile))}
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
							(cursorPath = pathAt(text, offset, parsed.format))}
					/>
				{:else if id === 'hints'}
					<HintsPane
						bind:text={hintsText}
						bind:editor={pane.of.hints}
						bind:dragging
						{dark}
						look="{display.look} {fonts}"
						reference={hintReference}
						format={settings.format}
						theme={settings.theme}
					/>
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
						<EditorPlaceholder>
							{`/* Scoped to the preview. Hooks: .au-table .au-th .au-td
   .au-chip .au-label .au-value .au-section, [data-key="…"] */
.au-td[data-key="amount"] { font-weight: 600; }`}
						</EditorPlaceholder>
					{/if}
				{:else if id === 'schema'}
					<div class="schema">
						<MonacoEditor
							bind:this={pane.of.schema}
							share="schema"
							bind:value={schemaText}
							{dark}
							look="{display.look} {fonts}"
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
				{:else}
					<div class="labels">
						{#if labels.shared.length}<SharedLabels
								shared={labels.shared}
								locale={format.locale}
							/>{/if}
						<div class="labels-editor">
							<MonacoEditor
								bind:this={pane.of.labels}
								share="labels"
								bind:value={() => labels.text, (v) => labels.edit(v)}
								{dark}
								look="{display.look} {fonts}"
							/>
							{#if !labels.text.trim()}
								<EditorPlaceholder>
									{`{
  "amount": "${t('app.labelsSampleLabel')}",
  "status": { "label": "…", "values": { "paid": "…" } }
}`}
								</EditorPlaceholder>
							{/if}
						</div>
					</div>
				{/if}
			{/snippet}
		</EditorTabs>
	</section>
{/snippet}

<!-- How a folder shows and what it makes, in its table's toolbar: a snippet, as Preview takes one. -->
{#snippet folderTools()}
	<FolderTools {folders} />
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
			{#if parsed.error && !restoring}
				<Banner
					tone="error"
					mono
				>
					{parsed.error}
				</Banner>
			{:else if parsed.duplicates}
				<DuplicateKeys
					duplicates={parsed.duplicates}
					locale={format.locale}
					onreveal={selectPathInEditor}
				/>
			{:else if parsed.csvProblems}
				<CsvWarnings
					problems={parsed.csvProblems}
					locale={format.locale}
					onreveal={(path, from) => selectPathInEditor(path, from, 'csv')}
				/>
			{:else if parsed.markdownAsText}
				<MarkdownAsText />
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
				/>
			{/if}
			<!-- A folder on show has no open file: these never show with the ones above. -->
			{#if folders.modesAt && folders.failure}
				<Banner tone="warn">{folders.failure}</Banner>
			{/if}
			{#each folders.notices as notice (notice)}
				<Banner tone="note">{notice}</Banner>
			{/each}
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
			{#if viewEdits.length && !keepsView}
				<SaveViewBar
					invalid={hints.invalid}
					onsave={() => (hintsText = editHints(hintsText, viewEdits))}
					onalways={() => (display.savesView = true)}
					ondiscard={() => previewRun++}
				/>
			{/if}
			<SidecarProblems
				hintErrors={hints.errors}
				labels={labels.edited}
				problems={sidecarProblems}
			/>
		{/if}
		<!-- A size container, so a table can fill the pane's height (cqh) and scroll inside it. -->
		<!-- Backspace comes from what has focus inside: a folder table's row. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="preview-scroll"
			class:faded={parsed.error}
			onclickcapture={startInBackground(showInEditor)}
			onkeydown={upAFolder}
		>
			{#if first}
				<PrintedName name={shown.printedName} />
			{/if}
			{#if parsed.hasValue}
				{@const onShow = folders.onShow}
				<!-- Out into the pane's padding, so a theme's background fills the pane;
			     the content stays where the padding puts it. -->
				{#key previewRun}<Preview
						value={parsed.value}
						actionTiles={onShow?.id === HOME_FOLDER ? isHomeTile : undefined}
						tableTools={first
						&& onShow
						&& folders.modesAt
						&& folders.modesAt.id !== HOME_FOLDER
							? folderTools
							: undefined}
						onviewedits={(e) => (viewEdits = e)}
						openLink={onShow
							? // A row's name opens by its commands (Enter, Shift+Enter); a click they don't take (Ctrl) opens nothing.
								() => ({ failed: true })
							: (href) => followLink(ws, href, openLinked)}
						rowCommands={folders.rowCommands}
						pickedCommands={folders.pickedCommands}
						groupCommands={folders.groupCommands}
						atHeading={shown.linkedHeading}
						hints={settings.hints}
						format={settings.format}
						paging={settings.paging}
						theme={settings.theme}
						css={settings.css}
						{reveal}
						schemaHints={settings.schemaHints}
						schema={settings.schema}
						schemaFiles={settings.schemaFiles}
						source={parsed.source}
						text={parsed.text}
						markPaths
						log={parsed.format === 'log'}
						ownSearch={false}
						{webMedia}
						localFile={onShow
							? (path) => folders.inShownFolder(onShow, path)
							: async (path) =>
									shown.opened.find((f) => f.name === path)?.file
									?? (await ws.fileBeside(path))
									?? (await exampleFile(shown.besideExample, path))}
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
		const held = heldModifier(e);
		if (held === 'alt' && e.code === 'KeyR' && focusSplitter()) {
			e.preventDefault();
			return;
		}
		if (held !== 'mod') return;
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
	<FreezeReport />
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
				<Logo class="logo" /><span class="home-name">Arbitrary UI</span>
			</a>
		</h1>
		<HeaderName
			{folders}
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
				disabled={!parsed.hasValue || exporting.busy || !!folders.onShow}
				onexport={(as) => exporting.run(as)}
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
		{#if folders.settingsOpen}
			<SettingsPage
				{display}
				addedLanguages={Object.keys(ws.catalogs)}
				bind:fileClick={folders.fileClick}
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
						<ClickedFileBar
							name={peeking.doc.name}
							onopen={() => {
								// Taken before the pane goes: `peeking` goes with it.
								const { open } = peeking;
								folders.closePeek();
								open();
							}}
							onclose={() => folders.closePeek()}
						/>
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
							<StructureView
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
		words={finding === peekFind && folders.peeking
			? folders.peeking.doc
			: settings}
		locale={format.locale}
		disabled={!findable}
		bind:input={findInput}
		bind:dragging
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
		.detail-pane {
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
	}
</style>
