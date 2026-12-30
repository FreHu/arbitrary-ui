<script lang="ts">
	import {
		placeCellLooks,
		rowsFound
	} from '@arbitrary-ui/core/infer/place-cell-looks';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import type { TablePart } from '@arbitrary-ui/core/infer/table-parts';
	import { untrack, type Snippet } from 'svelte';
	import {
		headingLevel,
		patternPath,
		selectQuery,
		valueOptions,
		type AuiOptions,
		type Path
	} from '@arbitrary-ui/core/infer/aui';
	import {
		withAuiEdits,
		type AuiEdit
	} from '@arbitrary-ui/core/infer/aui-edit';
	import { valueAt } from '@arbitrary-ui/core/infer/guards';
	import { carrySpellings } from '@arbitrary-ui/core/infer/values/written-digits';
	import { parseSpelled } from '@arbitrary-ui/core/infer/wire';
	import { SvelteMap } from 'svelte/reactivity';
	import {
		choiceBase,
		choiceEdits,
		shownOptions as withChoices,
		sameWhileEqual,
		writtenEdits,
		ViewChoices
	} from '../document/view-choices.svelte';
	import { showFrom, showOnly } from '../document/show-only';
	import type { CellChoices } from '../document/cell-choices';
	import SelectTrail from './SelectTrail.svelte';
	import { styleParent } from './shadow';
	import { rootScope, scopedCss } from './web-css';
	import { pageWebImages, WebImageAnswers } from './web-images.svelte';
	import WebImagesOffer from './WebImagesOffer.svelte';
	import {
		keysPlaced,
		type OwnKeys
	} from '@arbitrary-ui/core/infer/column-names';
	import UnusedKeys from './UnusedKeys.svelte';
	import {
		holdsMasked,
		masked as maskedValue,
		placedOptions,
		readied
	} from '@arbitrary-ui/core/infer/as-shown';
	import { blockEditPattern } from '@arbitrary-ui/core/infer/markdown/markdown-options';
	import type { NotEditable } from './edit-mode.svelte';
	import { hasOwnClick } from './table/clicks';
	import { shownPath as pathAsShown } from '@arbitrary-ui/core/infer/formats/normalize';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { selectShown } from './table/select-shown';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { everyRowPath } from './view-edits';
	import {
		formatValue,
		type FormatOptions
	} from '@arbitrary-ui/core/infer/values';
	import { isOpenApi } from '@arbitrary-ui/core/infer/formats/openapi';
	import {
		MarkdownDoc,
		markdownHeadings
	} from '@arbitrary-ui/core/infer/markdown';
	import {
		markOpenApi,
		pathStartsWith,
		optionsAt,
		rootOptionsOf,
		setSettings,
		type DocumentText,
		type FieldMenuAbout,
		type EditableParts,
		type ValueEditing,
		type RenderSettings,
		type RulesFrom,
		type LocalFile,
		type FilesBeside,
		type Paging,
		type WebMedia,
		type Reveal,
		type KeyMark
	} from './context';
	import type { ViewerHost } from '../types';
	import DocumentHeading from './DocumentHeading.svelte';
	import DocumentSearch from './find/DocumentSearch.svelte';
	import OutlineButton from './diagram/OutlineButton.svelte';
	import MaximizeButton from './MaximizeButton.svelte';
	import { hasContents } from './markdown/markdown-contents';
	import {
		OutlineFound,
		setOutlineFound
	} from './diagram/outline-shown.svelte';
	import { answerAt } from './tooltip.svelte.ts';
	import IconSettings from '~icons/lucide/sliders-horizontal';
	import IconEye from '~icons/lucide/eye';
	import IconEyeOff from '~icons/lucide/eye-off';
	import { showField, type HiddenIn } from './hidden-fields';
	import { datesItem } from './table/table-menu';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { isEmpty } from '@arbitrary-ui/core/infer/guards';
	import ContextMenu from './ContextMenu.svelte';
	import SidePanel from './SidePanel.svelte';
	import {
		markSidePanel,
		PANEL_ANCHOR_ROOM_REM,
		PANEL_BESIDE_REM,
		SidePanel as SidePanelState,
		type PanelSource
	} from './side-panel.svelte';
	import { fieldKind } from './field-kinds';
	import type { MenuItem } from './menu';
	import { valueSettings, type OptionSetter } from './table/value-settings';
	import {
		maximize,
		restoreOnEscape,
		toggleOnShortcut
	} from './maximize.svelte.ts';
	import { showScrollbarsOnHover } from './scrollbars';
	import IconSprite from './IconSprite.svelte';
	import LinkNote from './LinkNote.svelte';
	import {
		goTo,
		headingIn,
		linkFromRoot,
		shutBecause,
		type Created,
		type LinkHow,
		type OpenLink
	} from './links';
	import type {
		GroupCommands,
		PickedCommands,
		RowCommands
	} from './table/row-commands';
	import { inBackground } from './in-background';
	import { bringIntoView } from './bring-into-view';
	import { toast } from './toast';
	import { urlFragment, urlPath } from '@arbitrary-ui/core/input/folder-path';
	import { SchemaCheck } from './schema-check.svelte';
	import SchemaUnchecked from './SchemaUnchecked.svelte';
	import { FindHighlights } from './find/find-highlights';
	import type {
		DocumentFind,
		FindScope,
		Searchable
	} from './find/document-find.svelte';
	import { EmbeddedFiles } from './find/embedded-files.svelte';
	import { HiddenMatches } from './find/hidden-matches.svelte';
	import { pathKey, type SchemaErrors } from './schema-index';
	import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
	import { repeatedKeys } from '@arbitrary-ui/core/input/file-warnings';
	import type { DocSource } from './doc-source';
	import { QuerySelect } from './table/query-select.svelte';
	import MarkdownDocument from './markdown/MarkdownDocument.svelte';
	import RenderFailed from './RenderFailed.svelte';
	import Value from './Value.svelte';

	let {
		value,
		path = [],
		auiOptions: givenOptions = {},
		rulesFrom,
		ownKeys = {},
		onmasknotes,
		maskWarning,
		format = {},
		name,
		theme = '',
		css = '',
		hostCss = '',
		reveal,
		schemaOptions,
		schema,
		schemaFiles,
		source,
		text,
		edit,
		canEdit,
		notEditable,
		markPaths = false,
		log = false,
		tables,
		ownSearch = true,
		onoutlined,
		find,
		maximizable = true,
		searchOpener = true,
		openSearch,
		localFile,
		filesBeside,
		webMedia,
		imageAnswers,
		paging,
		tableTools,
		dataTools = true,
		openRow,
		treeOpen,
		actionTiles,
		onviewedits,
		choices: givenChoices,
		cells,
		onschemaerrors,
		onsearchable,
		duplicates,
		keyNotes,
		openLink,
		rowCommands,
		pickedCommands,
		groupCommands,
		atHeading,
		class: className = ''
	}: {
		value: unknown;
		/**
		 * Says where `value` sits in the document it was selected from: options, paths and `reveal` name it
		 * from there.
		 */
		path?: Path;
		auiOptions?: AuiOptions;
		/** Holds the aui file a comparison's rules come from, and how many it holds. */
		rulesFrom?: RulesFrom;
		/** Lists the options the document's own aui file sets (ownKeys). */
		ownKeys?: OwnKeys;
		/** Hears which of them hide nothing, a sentence each. */
		onmasknotes?: (notes: readonly string[]) => void;
		/** Hears of the masks that hide nothing, in place of the notes above the document (ViewerHost.maskWarning). */
		maskWarning?: ViewerHost['maskWarning'];
		format?: FormatOptions;
		/** Names the document for a screen reader, on the table or the tiles it shows as. */
		name?: string;
		/** Holds a theme's CSS, applied before the file's own. */
		theme?: string;
		/** Holds the CSS that comes with the document. */
		css?: string;
		/** Holds the CSS of whoever shows the document, after the document's own (ViewerSettings). */
		hostCss?: string;
		/** Gives a path to bring into view and flash. */
		reveal?: Reveal;
		/** Holds what the document's JSON Schema says, under `options`. */
		schemaOptions?: AuiOptions;
		/** Holds the JSON Schema's text: values that break it are flagged, once a worker has checked them. */
		schema?: string;
		/** Holds the files the schema's `$ref`s reach, by path from its folder. */
		schemaFiles?: Record<string, string>;
		/** Holds text that parses to `value` as bare JSON, when the host has it: the schema check copies that, not the value. */
		source?: DocSource;
		/** Holds the text `value` was read from, when the host has it: a value shown as code shows it as written. */
		text?: DocumentText;
		/** Edits a value in place while Edit is on, for a host that writes the text (see ValueEditing). */
		edit?: ValueEditing;
		/** Tells what of the document could be changed, Edit on or off; unset where the host can't write it. */
		canEdit?: EditableParts;
		/** Says why nothing of the document can be changed while Edit is on, for a click on a value to say; unset where it can, or Edit is off. */
		notEditable?: NotEditable;
		/**
		 * Values carry their path (`data-path`): for a host with the document's text, where Alt+click
		 * finds a value's place in it and `reveal` finds the value. Without text they are dead weight.
		 */
		markPaths?: boolean;
		/** The document was read as a log: no column starts hidden for being rare. */
		log?: boolean;
		/** Lists where a CSV's tables are (Parsed.tables): shown as tables, the file's totals as their footers. */
		tables?: readonly TablePart[];
		/** Shows the preview's own search box; off where its host finds across several views. */
		ownSearch?: boolean;
		/**
		 * Hears whether the document is a markdown page with an outline, for a host whose toolbar has the button that
		 * shows or hides it; unset, the button is in the corner.
		 */
		onoutlined?: (on: boolean) => void;
		/** Holds the find its host runs across several views (ownSearch off): the preview marks its words. */
		find?: DocumentFind;
		/**
		 * A button (and Shift+F11) fills the window with the document; off where the preview is all the
		 * window shows, or the host fills it its own way (the web app's status bar fills a pane).
		 */
		maximizable?: boolean;
		/** Shows the search's button in the document's corner; off where the host shows its own. */
		searchOpener?: boolean;
		/** Each new one opens the search: the host's own button. */
		openSearch?: { seq: number };
		/** Reads files beside the data, so its relative links to sounds and images show them. */
		localFile?: LocalFile;
		/** Lists the files beside the data, for `/embed` to offer. */
		filesBeside?: FilesBeside;
		/** Holds the reader's choice to load media from the web, which the host keeps; unset, each asks. */
		webMedia?: WebMedia;
		/**
		 * Holds the reader's answers to the offer to show this document's images from the web, for a host
		 * whose preview goes on to another document. Unset, they last as long as the preview.
		 */
		imageAnswers?: WebImageAnswers;
		/** Sets how the reader wants tables paged; unset, each starts with its own default and both controls. */
		paging?: Paging;
		/** Puts the host's own layout buttons in the top table's toolbar, in place of Table, Cards and Code. */
		tableTools?: Snippet;
		/** Offers the tools for reading data (formulas, Summarize columns, Show as code); false for a host's own listing. */
		dataTools?: boolean;
		/** Names the item the host has open beside the top table, by its key: the table marks it. */
		openRow?: string;
		/** Starts the top table with its tree open, when it is small. */
		treeOpen?: boolean;
		/** Tells which tiles are the host's actions rather than items: a line of their own, never picked. */
		actionTiles?: (row: Record<string, unknown>) => boolean;
		/**
		 * Reports what the reader changed in the view (sort, filters, totals, grouping, columns…) against the options, as edits
		 * to them, each time it changes: for a host that can write the options to save the view.
		 */
		onviewedits?: (edits: AuiEdit[]) => void;
		/**
		 * Holds what the reader chose in the view of this document (see ViewChoices). The host keeps one per
		 * document, so a choice outlives the views showing it. Unset, the preview keeps its own.
		 */
		choices?: ViewChoices;
		/** Holds what the reader can choose of how the text's cells are read (cellChoices), for a host that reads it by the choices. */
		cells?: CellChoices;
		/** Reports where the value breaks its schema, each time a check finishes: for a host that marks them in its text. */
		onschemaerrors?: (errors: SchemaErrors | undefined) => void;
		/**
		 * Hands over what a host's own find may search: the document masked as the views show it, and the part
		 * they show, where the select option leaves only one.
		 */
		onsearchable?: (searchable: Searchable) => void;
		/** Lists the keys written more than once in an object of the text: each is marked beside it. */
		duplicates?: DuplicateKey[];
		/** Lists what the host points out about keys, such as a page's two titles: each is marked beside its key. */
		keyNotes?: { path: Path; text: string }[];
		/**
		 * Hands a link inside the document to a path (`setup.md#install`) to the host: it opens it and says what
		 * it did, which the preview tells the reader when it kept the file shut. Without it the
		 * browser follows the link.
		 */
		openLink?: OpenLink;
		/** Gives the host's commands on a table's or tiles' row: first in its menu, on their keys, on its link. */
		rowCommands?: RowCommands;
		/** Gives the host's commands on several picked rows: the selection bar's, and their keys. */
		pickedCommands?: PickedCommands;
		/** Gives the host's commands on a group line of a table shown as a tree: first in its menu. */
		groupCommands?: GroupCommands;
		/** Holds the heading a link named in the file it opened (`install`): brought into view once it shows. */
		atHeading?: { fragment: string };
		/** Sets classes on the preview's root: where a theme's background reaches. */
		class?: string;
	} = $props();

	/** Holds the options with a markdown file's block names (`$.blocks.sales`) turned into the blocks' places. */
	const auiOptions = $derived(placedOptions(value, givenOptions));

	const ownChoices = new ViewChoices();
	const choices = $derived(givenChoices ?? ownChoices);
	/** Lists the reader's choices as edits to the options: what Save view writes. */
	const choiceChanges = $derived(
		choiceEdits(choices.list, { auiOptions, schemaOptions })
	);
	// The files' options changed (Save view wrote them, or someone edited them): the choices they now say
	// are the file's, so editing its text again takes effect.
	$effect.pre(() => {
		const base = { auiOptions, schemaOptions };
		untrack(() => choices.forgetWritten(base));
	});
	/** Holds the options as the views read them: the reader's choices over the file's, before anything saves them. */
	const shownOptions = $derived(withChoices(auiOptions, choiceChanges));
	/**
	 * Holds the mask edits as text, so masking (a walk over the whole document) runs again only when a
	 * mask changes, not when another choice does.
	 */
	const maskEdits = $derived(
		stringify(choiceChanges.filter((e) => e.option === 'mask'))
	);
	/** Holds the options masking reads: the file's with the reader's masks over them. */
	const maskOptions = $derived.by(() => {
		const edits = JSON.parse(maskEdits) as AuiEdit[];
		return edits.length ? withAuiEdits(auiOptions, edits) : auiOptions;
	});

	/** Holds the heading for the whole document, whatever the data holds. */
	/** Holds the options the document's own aui file sets, a markdown block's by its place. */
	const ownPlaced = $derived(
		value instanceof MarkdownDoc ? keysPlaced(ownKeys, value) : ownKeys
	);
	const heading = $derived(shownOptions.$?.heading?.trim() ?? '');

	/** Holds the select option's JSONPath query: only what it finds shows. */
	// With the reader's choices over the files': Show only this sets it as one (show-only.ts).
	const query = $derived(
		selectQuery(shownOptions, value instanceof MarkdownDoc)
	);
	const querySelect = new QuerySelect();
	$effect(() => querySelect.run(value, query, maskOptions, path, source));
	$effect(() => () => querySelect.stop());

	/** Holds what the select option leaves to show, masked, and where it sits in the document. */
	const picked = $derived(
		selectShown(
			// Before anything formats a cell, the ones the file formats on their own know it.
			placeCellLooks(value, path, schemaOptions, auiOptions),
			path,
			query,
			query ? querySelect.result : undefined,
			maskOptions
		)
	);
	/** Holds the same as read, for a mask's preview: made only once something asks. */
	const shownAsRead = $derived(
		selectShown(
			value,
			path,
			query,
			query ? querySelect.result : undefined,
			undefined
		)
	);
	/**
	 * Lists what the select option found, as read, each by its path in the document; undefined where
	 * the whole document shows (no query, or one that failed and leaves it).
	 */
	const selected = $derived.by(() => {
		const done = querySelect.result;
		if (!query || done?.query !== query || 'error' in done.result)
			return undefined;
		return done.result.matches.map((m) => ({
			value: m.value,
			path: [...path, ...m.path]
		}));
	});
	/** Holds the rows a query took out of their sheets, showing as they do there, with what says so (rowsFound). */
	const rowsPicked = $derived(
		'value' in picked
			&& picked.path === undefined
			&& Array.isArray(picked.value)
			&& selected
			? rowsFound(
					picked.value,
					selected.map((m) => m.path),
					schemaOptions
				)
			: undefined
	);
	const shown = $derived(
		rowsPicked ? { ...picked, value: rowsPicked.rows as unknown } : picked
	);
	/** Holds what the document and its schema say, with what rows taken out of their sheets keep of it. */
	const underOptions = $derived(
		rowsPicked ? { ...schemaOptions, ...rowsPicked.options } : schemaOptions
	);
	const shownPath = $derived('value' in shown ? (shown.path ?? []) : []);
	/** Tells whether there are several matches: their list has no place in the document to point back to. */
	const listed = $derived('value' in shown && shown.path === undefined);
	/**
	 * Holds the place the select option names, where it names one (`$.data.search.nodes`): the trail
	 * above shows it, each step widening the view. A query that searches (`..`, a filter) has none.
	 */
	const trailPath = $derived(
		query && !listed && 'value' in shown ? patternPath(query) : undefined
	);

	/**
	 * Holds, where several matches show as a list, each one's path in the document, as JSON: a value's
	 * path in the list starts with its place in it, which listedPath reads back (an Alt+click).
	 */
	const listedPaths = $derived(
		listed && selected ? stringify(selected.map((m) => m.path)) : undefined
	);
	/** Holds what a host's find searches: the part shown, masked, its paths read in the document. */
	const scope = $derived.by((): FindScope | undefined => {
		const parts = selected;
		if (!parts || !('value' in shown)) return undefined;
		if (parts.length === 1) {
			const [{ path: at }] = parts;
			return { value: shown.value, toDocument: (p) => [...at, ...p] };
		}
		return {
			value: shown.value,
			toDocument: (p) =>
				p.length ? [...parts[Number(p[0])].path, ...p.slice(1)] : p
		};
	});
	/** Tells whether masks cover any value of the document. */
	const masksAny = () => holdsMasked(value, maskOptions, path);
	/** Holds the value with the masks applied: itself where nothing is masked. */
	const masked = $derived('value' in shown ? shown.value : undefined);
	const asRead = $derived(
		'value' in shownAsRead ? shownAsRead.value : undefined
	);
	const searchable = $derived<Searchable>({
		// While a query runs, or where one fails, nothing masked is at hand yet.
		value:
			!query && 'value' in shown
				? shown.value
				: maskedValue(value, maskOptions, path),
		masks: masksAny,
		scope,
		// The text describes the document as read, which masking left alone.
		source: masked === asRead && !query ? source : undefined
	});
	// Untracked: what the host reads to take it in is no part of this effect.
	$effect(() => {
		if (!onsearchable) return;
		const s = searchable;
		untrack(() => onsearchable(s));
	});

	// Wrappers off, `$ref`s resolved, as every host reads a document (as-shown.ts).
	const doc = $derived(readied(masked));
	/** Holds the document as `doc` but unmasked, for a mask's preview: made only once something asks. */
	const unmaskedDoc = $derived(masked === asRead ? doc : readied(asRead));
	/** Learns from the markdown page whether the files it embeds give it an outline. */
	const outlineFound = new OutlineFound();
	setOutlineFound(outlineFound);
	/** Tells whether the document is a markdown page with an outline, which the corner shows or hides. */
	const outlined = $derived(
		doc.value instanceof MarkdownDoc
			&& (hasContents(markdownHeadings(doc.value)) || outlineFound.has)
	);
	const outlineHere = $derived(outlined && !onoutlined);
	$effect(() => {
		if (!onoutlined) return;
		onoutlined(outlined);
		return () => onoutlined(false);
	});
	/** Holds the field the value is, for what a field's name tells (`tags` as chips). */
	const key = $derived(
		typeof shownPath.at(-1) === 'string'
			? (shownPath.at(-1) as string)
			: undefined
	);
	/** Holds the tables whose filter or search hides rows, for a find to mark its matches in them. */
	const hiding = new HiddenMatches();
	/** Holds the files a markdown document's embeds show, for a find to search them with it. */
	const embedded = new EmbeddedFiles();
	/** Holds the latest of the host's reveals and the document search's. */
	let revealed = $state.raw<Reveal>();
	/**
	 * Marks that a value was revealed, one the search found or the host named: values carry their paths
	 * from then on, so it can be found, scrolled to and flashed.
	 */
	let searched = $state(false);
	$effect.pre(() => {
		if (!reveal) return;
		revealed = { ...reveal, path: asShown(reveal.path) };
		searched = true;
	});
	/**
	 * Turns a path the host names, in the document as read, into the one the views show it at: they
	 * show it unwrapped (normalize), a Firestore field's `fields.items.integerValue` as `items`.
	 */
	function asShown(at: Path): Path {
		// Several matches show as a list of them: a path in one is its place in the list.
		if (listed && selected) {
			const i = selected.findIndex((m) => pathStartsWith(at, m.path));
			if (i < 0) return at;
			const m = selected[i];
			return [i, ...pathAsShown(m.value, at.slice(m.path.length))];
		}
		if (!pathStartsWith(at, path)) return at;
		return [...path, ...pathAsShown(value, at.slice(path.length))];
	}
	function revealFound(path: Path, occurrence?: number) {
		searched = true;
		revealed = { path, occurrence, seq: (revealed?.seq ?? 0) + 1 };
	}
	/** The source text describes the shown value only where masking and unwrapping changed nothing. */
	const searchSource = $derived(doc.value === value ? source : undefined);
	/**
	 * Holds what this preview's own search covers where the part shown sits inside the document (the
	 * select option, a part handed in at `path`): its matches named by their paths in the document, as
	 * the values carry them, so they are marked and gone to. Several matches are a list of their own.
	 */
	const searchScope = $derived.by((): FindScope | undefined => {
		const at = shownPath;
		const part = doc.value;
		if (listed || !at.length || part instanceof MarkdownDoc) return undefined;
		return { value: part, toDocument: (p) => [...at, ...p] };
	});

	// Checks the value as read, not as shown: the schema describes the file, wrappers and all.
	const check = new SchemaCheck();
	$effect(() => {
		if (value instanceof MarkdownDoc) check.run(undefined, undefined);
		else check.run(value, schema, schemaFiles, source);
	});
	$effect(() => () => check.stop());
	$effect(() => onschemaerrors?.(check.result));
	/** Holds the marks beside keys: each key the text repeats, then the host's notes (on one key, both said). */
	const keyMarks = $derived.by(() => {
		if (!duplicates?.length && !keyNotes?.length) return undefined;
		// Built whole, then read only: a plain map, not reactive state.
		const marks: Record<string, KeyMark> = {};
		for (const d of repeatedKeys(duplicates ?? [], { locale: format?.locale }))
			marks[pathKey(d.path)] = { kind: 'repeated', text: d.text };
		for (const n of keyNotes ?? []) {
			const key = pathKey(n.path);
			const had = Object.hasOwn(marks, key) ? marks[key] : undefined;
			marks[key] = had
				? { ...had, text: `${had.text}\n${n.text}` }
				: { kind: 'note', text: n.text };
		}
		return new Map(Object.entries(marks));
	});

	markOpenApi(() => isOpenApi(doc.value));
	/** Holds the page's images and CSS from the web that wait for the reader, offered once above it. */
	const ownAnswers = new WebImageAnswers();
	const images = pageWebImages(() => imageAnswers ?? ownAnswers);
	/** Shows only the value at `at`, a path in the document (Show only this). */
	const onlyThis = (at: Path) => showOnly(choices, at);
	/**
	 * Tells whether the values shown are the text's own, for editing them. A selected value isn't at its place in the
	 * text: nothing of it is edited. Of a masked document, what the masks leave is.
	 */
	const editsShown = () =>
		doc.value === value || (masked !== asRead && unmaskedDoc.value === value);
	/** Gives what a click on a value says while Edit is on and nothing shown can be changed. */
	function whyNotEdited(): string | undefined {
		if (notEditable === 'unwrapped') return t('table.editUnwrapped');
		if (notEditable === 'format') return t('table.editFormat');
		if (notEditable) return t('document.editBlockedOn', { why: notEditable });
		return edit && !editsShown() ? t('table.editPart') : undefined;
	}
	/** Answers a click on a value that nothing here can change, where the click has nothing else to do. */
	function sayNotEdited(e: MouseEvent) {
		const why = whyNotEdited();
		if (!why || e.defaultPrevented || !getSelection()?.isCollapsed) return;
		if (hasOwnClick(e.target)) return;
		const at = (e.target as Element).closest(
			'.au-td[data-key], [data-path], .au-text'
		);
		if (at && !at.querySelector('.au-table')) answerAt(at, why);
	}
	const rendering: RenderSettings = {
		get fileOptions() {
			return auiOptions;
		},
		get auiOptions() {
			return shownOptions;
		},
		get format() {
			return format;
		},
		get root() {
			return doc.value;
		},
		get name() {
			return name;
		},
		get ids() {
			return doc.ids;
		},
		get reveal() {
			return revealed;
		},
		hiding,
		embedded,
		get schemaOptions() {
			return underOptions;
		},
		get schemaErrors() {
			return listed ? undefined : check.result;
		},
		get keyMarks() {
			return listed ? undefined : keyMarks;
		},
		get schemaVariants() {
			return check.variants;
		},
		get markPaths() {
			return markPaths || searched;
		},
		get tables() {
			return tables;
		},
		get log() {
			return log;
		},
		get webMedia() {
			return webMedia;
		},
		get paging() {
			return paging;
		},
		get actionTiles() {
			return actionTiles;
		},
		get tableTools() {
			return tableTools;
		},
		get dataTools() {
			return dataTools;
		},
		get openRow() {
			return openRow;
		},
		get treeOpen() {
			return treeOpen;
		},
		get localFile() {
			return localFile;
		},
		get filesBeside() {
			return filesBeside;
		},
		get text() {
			return doc.value === value ? text : undefined;
		},
		spellNumbers() {
			if (!text || listed) return;
			const read = parseSpelled(text.text, text.format);
			carrySpellings(valueAt(read, shownPath), doc.value);
		},
		get edit() {
			return edit && editsShown() ? edit : undefined;
		},
		get canEdit() {
			return canEdit && editsShown() ? canEdit : undefined;
		},
		maskedAt(at: Path) {
			if (masked === asRead || listed) return false;
			const inside = at.slice(shownPath.length);
			return !Object.is(
				valueAt(doc.value, inside),
				valueAt(unmaskedDoc.value, inside)
			);
		},
		get masks() {
			return masksAny();
		},
		get choices() {
			return choices;
		},
		// Not in markdown, which select doesn't reach, nor in a list of several matches, whose paths are its own.
		get showOnly() {
			return doc.value instanceof MarkdownDoc || listed ? undefined : onlyThis;
		},
		get cells() {
			return cells;
		},
		get savesView() {
			return !!onviewedits;
		},
		get codeCards() {
			return codeCards;
		},
		get fieldMenu() {
			return onviewedits ? openFieldMenu : undefined;
		},
		unmasked(at: Path) {
			if (listed || !pathStartsWith(at, shownPath)) return undefined;
			return valueAt(unmaskedDoc.value, at.slice(shownPath.length));
		},
		get rowCommands() {
			return rowCommands;
		},
		get pickedCommands() {
			return pickedCommands;
		},
		get groupCommands() {
			return groupCommands;
		},
		get rulesFrom() {
			return rulesFrom;
		},
		get ownKeys() {
			return ownPlaced;
		}
	};
	setSettings(rendering);

	/** Holds the menu of a field that is no column (an object's): where it opened, on which field. */
	let fieldMenuAt = $state<{
		x: number;
		y: number;
		path: Path;
		about: FieldMenuAbout;
	}>();
	/** Holds the field whose settings panel is open, and whether its name shows beside its value. */
	let fieldPanelAt = $state<{ path: Path; beside?: boolean }>();
	function openFieldMenu(
		path: Path,
		about: FieldMenuAbout,
		at: { x: number; y: number }
	) {
		fieldMenuAt = { ...at, path, about };
	}
	/** Lists the hidden fields a field's menu shows again, a group per object that hides some, named where it isn't the one the field is in. */
	const hiddenItems = (path: Path, hidden: readonly HiddenIn[]): MenuItem[] =>
		hidden
			.filter((h) => h.fields.length)
			.map((h) => {
				const count = h.fields.length;
				const n = formatCount(count, format.locale);
				const last = h.at.length >= path.length ? path.at(-1) : undefined;
				return {
					group:
						typeof last === 'string'
							? t('value.hiddenFieldsIn', {
									n,
									count,
									name: labelAt(path, last)
								})
							: t('value.hiddenFields', { n, count }),
					key: h.at.length >= path.length ? 'field.hiddenIn' : 'field.hidden',
					items: h.fields.map((f) => ({
						label: f.label,
						icon: IconEye,
						onclick: () => showField(rendering, [...h.at, f.key])
					}))
				};
			});
	/** Reads the value at a path of the document as it shows, with the object it sits in. */
	function shownAt(at: Path) {
		if (listed || !pathStartsWith(at, shownPath)) return undefined;
		const inside = at.slice(shownPath.length);
		return {
			value: valueAt(doc.value, inside),
			parent: valueAt(doc.value, inside.slice(0, -1))
		};
	}
	/** Gives a key's label at `at` as the views show it: its option's label, else a readable one. */
	const labelAt = (at: Path, key: string) =>
		keyLabel(key, format, optionsAt(rendering, at)?.label);
	/** Names a field by its keys from the document down, list positions left out: "Orders › Customer › Name". */
	function fieldTitle(at: Path): string {
		const names: string[] = [];
		for (let i = shownPath.length; i < at.length; i++) {
			const k = at[i];
			if (typeof k === 'string') names.push(labelAt(at.slice(0, i + 1), k));
		}
		return names.join(' › ');
	}
	/**
	 * Says what the field's settings apply to: the field in every item of the nearest list above it, as
	 * the options name it (`$.orders[].customer.name`). Nothing where no list is above it.
	 */
	function fieldScope(at: Path): string | undefined {
		const i = at.findLastIndex((k) => typeof k === 'number');
		if (i < 0) return undefined;
		const list = at.slice(0, i);
		const k = list.at(-1);
		return typeof k === 'string'
			? t('fieldSettings.scope', { list: labelAt(list, k) })
			: t('fieldSettings.scopeAny');
	}
	/** Makes the setter of the field's options, for every item of the list it is in, kept until Save view writes them. */
	function fieldSetter(at: Path): OptionSetter {
		return (option, value) => choices.set(at, option, value ?? null);
	}
	const fieldMenuItems = $derived.by((): MenuItem[] => {
		const m = fieldMenuAt;
		if (!m) return [];
		const { beside, object, hidden } = m.about;
		const title = {
			title: fieldTitle(m.path) || t('structure.topLevel'),
			subtitle: fieldScope(m.path),
			description: optionsAt(rendering, m.path)?.description
		};
		const shownAgain = hiddenItems(m.path, hidden);
		if (object) return [title, ...shownAgain];
		return [
			title,
			{
				label: t('fieldSettings.open'),
				icon: IconSettings,
				onclick: () => {
					fieldPanelAt = { path: m.path, beside };
					panel.show(fieldSource);
				}
			},
			{
				label: t('menu.hide'),
				icon: IconEyeOff,
				onclick: () =>
					choices.setUnless(
						false,
						m.path,
						'hidden',
						true,
						choiceBase(rendering)
					)
			},
			...shownAgain
		];
	});
	/** Builds the settings panel of a field that is no column: its name, and how its values read. */
	const fieldPanel = $derived.by(() => {
		const opened = fieldPanelAt;
		if (!opened) return undefined;
		const at = opened.path;
		const shown = shownAt(at);
		const filled = shown && !isEmpty(shown.value) ? shown : undefined;
		const own = optionsAt(rendering, at);
		const last = at.at(-1);
		const key = typeof last === 'string' ? last : undefined;
		const set = fieldSetter(at);
		const kind =
			filled && fieldKind(key, filled.value, filled.parent, format, own);
		const written = rendering.unmasked?.(at);
		const dated =
			own?.dateFormat !== undefined
			|| (filled
				&& formatValue(key, filled.value, filled.parent, format, own).kind
					=== 'date');
		// A value shown as a heading takes its name's place already.
		const labelled = opened.beside && !headingLevel(own);
		const labelShown = !own?.labelHidden;
		return {
			column: pathKey(at),
			title: fieldTitle(at),
			subtitle: fieldScope(at),
			kind,
			label:
				key === undefined
					? undefined
					: {
							value: labelAt(at, key),
							set: (text: string) => set('label', text || undefined)
						},
			description: {
				value: own?.description ?? '',
				set: (text: string) => set('description', text.trim() || undefined)
			},
			sections: [
				{
					heading: t('columnSettings.shows'),
					items: [
						...valueSettings({
							key,
							own,
							sample: filled,
							writtenSample:
								(typeof written === 'string' && written !== '')
								|| typeof written === 'number'
									? written
									: undefined,
							format,
							numbers: typeof filled?.value === 'number',
							money: kind === 'money',
							set,
							putBack: (option) =>
								choices.putBack(at, option, choiceBase(rendering))
						}),
						...(dated
							? [
									datesItem(own?.dateFormat ?? 'auto', (style) =>
										choices.setUnless(
											style === 'auto',
											at,
											'dateFormat',
											style,
											choiceBase(rendering)
										)
									)
								]
							: []),
						...(labelled
							? [
									{
										label: t('menu.showLabel'),
										checked: labelShown,
										onclick: () =>
											choices.setUnless(
												!labelShown,
												at,
												'labelHidden',
												labelShown,
												choiceBase(rendering)
											)
									}
								]
							: [])
					]
				}
			]
		};
	});
	// Scrollbars show on the box under the pointer only, across the page (scrollbars.ts).
	$effect(showScrollbarsOnHover);

	/** Holds the mode picked above a value shown as code or as tiles, by pathKey, for its table to open in: never saved. */
	const codeCards = new SvelteMap<string, boolean>();
	// A markdown file's block is saved under the key its options already use, else by its name, which editing
	// the text can't move.
	$effect(() => {
		const edits = writtenEdits(choiceChanges);
		onviewedits?.(
			value instanceof MarkdownDoc
				? edits.map((e) => ({
						...e,
						pattern: blockEditPattern(e.pattern, givenOptions, value)
					}))
				: edits
		);
	});

	let root: HTMLDivElement;
	/** Names this preview's root, which its theme and the file's CSS are scoped to (rootScope). */
	const rootId = $props.id();

	/** Holds the side panel the tables below publish to (side-panel.svelte.ts). */
	const panel = new SidePanelState();
	markSidePanel(panel);
	/** Shows a field's settings in the panel, as a table shows a column's. */
	const fieldSource: PanelSource = {
		get title() {
			return fieldPanel?.title ?? '';
		},
		settings: () => fieldPanel,
		closeSettings: () => {
			fieldPanelAt = undefined;
			panel.forget(fieldSource);
		}
	};
	/**
	 * Tells whether the viewer's own box has room for the panel beside the document: the panel and a
	 * useful strip of table. Narrower, the panel goes below, as on a phone; a window or a host's pane
	 * alike, by the viewer's width, not the screen's.
	 */
	let roomBeside = $state(true);
	$effect(() => {
		const measure = (width: number) => {
			const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
			roomBeside = width >= PANEL_BESIDE_REM * rem;
		};
		// At once, so a narrow viewer never shows the panel beside for a frame; then as it resizes.
		measure(root.clientWidth);
		const observer = new ResizeObserver(([entry]) =>
			measure(entry.contentRect.width)
		);
		observer.observe(root);
		return () => observer.disconnect();
	});

	/**
	 * Keeps what the panel was opened for in sight where it docks below, over the page's lower part: a
	 * table with too little of itself above the panel scrolls up to its top. One already in sight, or
	 * scrolled into, stays where it is.
	 */
	$effect(() => {
		const anchor = panel.anchor;
		if (!panel.source || roomBeside || !anchor) return;
		const frame = requestAnimationFrame(() => {
			const aside = root.querySelector<HTMLElement>(':scope > .au-side-panel');
			if (!aside || !anchor.isConnected) return;
			const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
			const room =
				aside.getBoundingClientRect().top - anchor.getBoundingClientRect().top;
			if (room >= PANEL_ANCHOR_ROOM_REM * rem) return;
			anchor.scrollIntoView({
				block: 'start',
				behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
					? 'auto'
					: 'smooth'
			});
		});
		return () => cancelAnimationFrame(frame);
	});

	/** Holds what became of the last link the host couldn't open, said under it. */
	let linkNote = $state<{
		anchor: HTMLElement;
		message: string;
		create?: () => Promise<Created>;
		pick?: { path: string; open: () => void }[];
	}>();

	/** Gives the link's own address, when it is a path in the document's folder: not `#…`, `https:`, `//host`. */
	const pathLink = (a: HTMLAnchorElement) => {
		const href = a.getAttribute('href') ?? '';
		return href.startsWith('#') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)
			? undefined
			: href;
	};

	/** Finds the link `e` landed on, in this preview. */
	const linkOf = (e: MouseEvent) => {
		const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
		return a && root.contains(a) ? a : undefined;
	};

	/**
	 * A `#heading` link scrolls here; a link to a path goes to the host, whatever the keys held,
	 * and never to the browser, which would ask the page's own server for it.
	 */
	function onAnchorClick(e: MouseEvent) {
		if (e.defaultPrevented || e.button !== 0) return;
		const a = linkOf(e);
		if (!a) return;
		const href = a.getAttribute('href') ?? '';
		if (href.startsWith('#')) {
			if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			const fragment = urlFragment(href);
			if (fragment === undefined) return;
			const target = headingIn(root, fragment);
			if (target) goTo(target);
			return;
		}
		if (!openLink || pathLink(a) === undefined) return;
		e.preventDefault();
		inBackground(followLink(a, href, openLink, { beside: e.shiftKey }));
	}

	/** Asks the host to open a link, and says under it what kept it shut. */
	async function followLink(
		a: HTMLElement,
		href: string,
		open: OpenLink,
		how?: LinkHow
	) {
		linkNote = undefined;
		const r = await open(href, how);
		const message = shutBecause(r, urlPath(href) ?? href);
		if (message && a.isConnected)
			linkNote = {
				anchor: a,
				message,
				create: 'missing' in r ? r.create : undefined,
				pick:
					'several' in r
						? r.several.map((path) => ({
								path,
								open: () =>
									inBackground(followLink(a, linkFromRoot(path, href), open))
							}))
						: undefined
			};
	}

	// Listens by delegation, so the preview's root stays a plain element: a link is handled
	// wherever it is written, in a paragraph or a table cell. A middle click on a path would
	// open the page's own server's answer in a tab: the host has it instead.
	$effect(() => {
		const el = root;
		const handler = (e: MouseEvent) => onAnchorClick(e);
		const middle = (e: MouseEvent) => {
			const a = e.button === 1 && openLink ? linkOf(e) : undefined;
			if (!a || pathLink(a) === undefined) return;
			e.preventDefault();
			inBackground(followLink(a, pathLink(a)!, openLink!));
		};
		el.addEventListener('click', handler);
		el.addEventListener('auxclick', middle);
		return () => {
			el.removeEventListener('click', handler);
			el.removeEventListener('auxclick', middle);
		};
	});

	// Brings the heading a link named into view once the file it opened shows: sections and tables render over
	// a few frames, so it is looked for until it is there or they have passed.
	$effect(() => {
		const fragment = atHeading?.fragment;
		if (!fragment) return;
		let frames = 0;
		let id = requestAnimationFrame(function step() {
			const target = headingIn(root, fragment);
			if (target) goTo(target);
			else if (++frames < 30) id = requestAnimationFrame(step);
			else
				toast(t('link.noHeading', { heading: fragment }), root, {
					tone: 'warn'
				});
		});
		return () => cancelAnimationFrame(id);
	});
	/** Marks whether the whole document is shown over the window (see maximize.svelte.ts); a table in it can lie over that. */
	let maximized = $state(false);

	/** Finds the rendered element for the longest part of `path` there is one for. */
	function deepest(path: Path): HTMLElement | undefined {
		let best: HTMLElement | undefined;
		let bestLength = -1;
		for (const el of root.querySelectorAll<HTMLElement>('[data-path]')) {
			const p = JSON.parse(el.dataset.path!) as Path;
			if (p.length > bestLength && pathStartsWith(path, p))
				[best, bestLength] = [el, p.length];
		}
		return best;
	}

	/** Tells whether something below `path` shows, where `path` itself has no element. */
	function shownBelow(path: Path): boolean {
		const below = `${stringify(path).slice(0, -1)},`;
		for (const el of root.querySelectorAll<HTMLElement>('[data-path]'))
			if (el.dataset.path!.startsWith(below)) return true;
		return false;
	}

	/** Holds the find this preview's own search box runs, once the box has made it. */
	let ownFind = $state.raw<DocumentFind>();
	/** Holds the find whose words this preview marks: the host's, else its own search box's. */
	const marking = $derived(find ?? ownFind);
	const highlights = new FindHighlights();
	/** Holds the occurrence gone to last, marked more strongly, while the find it is in stays. */
	let markedCurrent: { path: Path; occurrence: number } | undefined;
	/** Marks the find's words in the values it matched, `current` (or the last gone to) more strongly; returns that occurrence. */
	function markFound(current = markedCurrent) {
		markedCurrent = current;
		const f = marking;
		const text = f?.query.trim();
		return highlights.mark(
			root,
			text ? { text, regex: f!.regex, words: f!.words } : undefined,
			(f === find ? hostFound : f?.found?.paths) ?? [],
			current
		);
	}
	/** Holds what says how values show, the same while it says the same: a sort chosen makes every option anew. */
	const showing = $derived.by(
		sameWhileEqual(() => ({
			options: {
				// An embedded file's, at the places it shows, under the document's own.
				auiOptions: valueOptions({
					...embedded.auiOptions,
					...rendering.auiOptions
				}),
				schemaOptions: valueOptions({
					...embedded.schemaOptions,
					...rendering.schemaOptions
				})
			},
			format: rendering.format,
			language: uiLanguage(),
			from: listed ? [] : shownPath
		}))
	);
	/** Gives the marked find how the values it searches show, by their paths as it has them: a host's find reads the document as written. */
	$effect(() => {
		const f = marking;
		const { options, format, from } = showing;
		const hosts = f === find;
		untrack(() =>
			f?.setShownBy({
				format,
				optionsAt: (at) => {
					const shownAt = everyRowPath(
						hosts
							? asShown(scope ? scope.toDocument(at) : [...path, ...at])
							: [...from, ...at]
					);
					return shownAt.length
						? optionsAt(options, shownAt)
						: rootOptionsOf(options);
				}
			})
		);
	});
	$effect(() => {
		const f = marking;
		const { files } = embedded;
		return untrack(() => f?.showEmbeds(files));
	});
	/** Holds where the host's find matched, as the views show it: it searched the document as read. */
	const hostFound = $derived(find?.found?.paths.map(asShown));
	// Tells the find which of its matches this preview's tables hide, its paths read as they show them.
	$effect(() => {
		const f = marking;
		if (!f) return;
		const shown = (p: Path) => (f === find ? asShown(p) : p);
		return untrack(() =>
			f.hiding.add({
				hiddenBy: (p) => hiding.hiddenBy(shown(p)),
				show: (p, by) => hiding.show(shown(p), by)
			})
		);
	});
	// Marks them again as what shows changes: rows scrolled to or a page turned, a section opened,
	// the matches growing as the search goes on. Once a frame at most.
	$effect(() => {
		const f = marking;
		void f?.query;
		void f?.regex;
		void f?.words;
		void f?.found;
		if (!f?.query.trim()) markedCurrent = undefined;
		untrack(() => markFound());
		let frame = 0;
		const again = new MutationObserver(() => {
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				markFound();
			});
		});
		again.observe(root, {
			childList: true,
			subtree: true,
			characterData: true
		});
		return () => {
			again.disconnect();
			cancelAnimationFrame(frame);
		};
	});
	$effect(() => () => highlights.clear());

	// Sections open and tables page level by level as each renders, so wait until the whole
	// path shows or a few frames pass, then scroll to the deepest part of it and flash it.
	$effect(() => {
		if (!revealed) return;
		const { path } = revealed;
		let frames = 0;
		let id = requestAnimationFrame(function step() {
			const el = deepest(path);
			// A value shown as what it holds (JSON in a string, as its fields) shows only below its path.
			const whole =
				(el && JSON.parse(el.dataset.path!).length === path.length)
				|| shownBelow(path);
			if (!whole && ++frames < 20) {
				id = requestAnimationFrame(step);
				return;
			}
			if (!el) return;
			for (const old of root.querySelectorAll('.au-flash'))
				old.classList.remove('au-flash');
			// A find's step goes to the occurrence itself, marked; a value showing it only in its raw
			// form (a date shown formatted) is flashed whole.
			const at =
				whole && revealed!.occurrence !== undefined
					? markFound({ path, occurrence: revealed!.occurrence })
					: undefined;
			if (at) {
				bringIntoView(at.startContainer.parentElement ?? el, 'center');
				return;
			}
			bringIntoView(el, 'center');
			// Restarts the animation when the same element flashes again.
			void el.offsetWidth;
			el.classList.add('au-flash');
		});
		return () => cancelAnimationFrame(id);
	});

	// Applies the theme, then the file's own CSS: later in the page, so the file's wins a tie. All are
	// nested under this preview's own root, so bare selectors reach only this preview, not another
	// viewer on the same page (the web app's Files pane is one). textContent (not
	// innerHTML) means a stray </style> can't escape into markup. What they'd load from the web
	// waits for the reader's sites, or their answer to the page's offer, which counts it. What the file's own
	// CSS would load waits for the answer, whatever sites are allowed (WebImages.stylesLoad).
	const pageSheets = $derived.by(() => {
		const sites = images.sitesWith(webMedia?.sites ?? []);
		return (
			[
				['theme', theme, sites],
				['custom', css, images.stylesLoad],
				['host', hostCss, sites]
			] as const
		)
			.filter(([, text]) => text.trim())
			.map(([kind, text, from]) => ({
				kind,
				...scopedCss(rootScope(rootId), text, from)
			}));
	});
	images.hold(() =>
		pageSheets.flatMap(({ kind, blocked }) =>
			blocked.map((url) => ({ url, styles: kind === 'custom' }))
		)
	);
	$effect(() => {
		const sheets = pageSheets.map(({ kind, css: text }) => {
			const el = document.createElement('style');
			el.dataset.arbitraryUi = kind;
			el.textContent = text;
			styleParent(root).append(el);
			return el;
		});
		return () => sheets.forEach((el) => el.remove());
	});
</script>

{#snippet docTools()}
	{#if maximizable}
		<MaximizeButton
			{maximized}
			onclick={() => (maximized = !maximized)}
			class="code-tool"
		/>
	{/if}
	{#if outlineHere}<OutlineButton class="code-tool" />{/if}
{/snippet}

<svelte:window
	onkeydown={(e) => {
		if (maximized) restoreOnEscape(e, root, () => (maximized = false));
		// Where the host fills the window its own way (the web app's panes), not the shortcut either.
		if (maximizable) toggleOnShortcut(e, root, () => (maximized = !maximized));
	}}
/>

<!-- Its own text color, from the palette as a theme sets it here: inherited from the page, the
     color would be resolved there, before the theme. -->
<div
	bind:this={root}
	data-au-root={rootId}
	data-listed={listedPaths}
	class={[
		`au-root root ${className}`,
		{
			beside: !!panel.source && roomBeside,
			below: !!panel.source && !roomBeside
		}
	]}
	lang={format.locale}
	{@attach maximize(() => maximized)}
	{@attach (el) => {
		el.addEventListener('click', sayNotEdited);
		return () => el.removeEventListener('click', sayNotEdited);
	}}
>
	<div class="au-doc doc">
		{#if ownSearch}
			<DocumentSearch
				value={doc.value}
				source={searchSource}
				scope={searchScope}
				masks={masksAny}
				onreveal={revealFound}
				onfind={(f) => (ownFind = f)}
				tools={maximizable || outlineHere ? docTools : undefined}
				opener={searchOpener}
				opens={openSearch}
			/>
		{:else if maximizable || outlineHere}
			<div class="au-doc-tools corner-tools screen-only">
				{@render docTools()}
			</div>
		{/if}
		<DocumentHeading
			{heading}
			{choices}
			written={auiOptions.$?.heading}
			editable={!!onviewedits}
		/>
		<WebImagesOffer {images} />
		<UnusedKeys
			own={ownKeys}
			{value}
			auiOptions={shownOptions}
			embeds={embedded.files}
			onnotes={onmasknotes}
			onunused={maskWarning}
		/>
		{#if 'pending' in shown}
			<p class="au-select au-select-running note">
				{t('select.running', { query: query! })}
			</p>
		{:else if 'deeperThan' in shown}
			<p class="au-select au-select-error note error">
				{t('select.tooDeep', {
					query: query!,
					n: formatCount(shown.deeperThan, format.locale)
				})}
			</p>
		{:else if 'none' in shown}
			<p class="au-select au-select-none note">
				{t('select.none', { query: query! })}
			</p>
		{:else if doc.value instanceof MarkdownDoc}
			<MarkdownDocument doc={doc.value} />
		{:else}
			{#if query && trailPath}
				<SelectTrail
					path={trailPath}
					locale={format.locale}
					onpick={(at) => showFrom(choices, at, auiOptions)}
				/>
			{:else if query && shown.count !== undefined}
				<p class="au-select au-select-caption note caption">
					{t('select.caption', {
						query,
						count: shown.count,
						n: formatCount(shown.count, format.locale)
					})}
				</p>
			{/if}
			{#if !listed}
				<SchemaUnchecked unchecked={check.unchecked} />
			{/if}
			<!-- The root's own failure (its shape, its plugin's check): each value below has its own. -->
			<svelte:boundary
				onerror={(e) => console.error('Showing the document failed:', e)}
			>
				<Value
					value={doc.value}
					path={shownPath}
					{key}
					alone
				/>
				{#snippet failed()}
					<RenderFailed value={doc.value} />
				{/snippet}
			</svelte:boundary>
		{/if}
	</div>
	<SidePanel {panel} />
	<IconSprite />
	{#key linkNote}
		{#if linkNote}
			<LinkNote
				{...linkNote}
				onclose={() => (linkNote = undefined)}
			/>
		{/if}
	{/key}
	{#if fieldMenuAt}
		<ContextMenu
			x={fieldMenuAt.x}
			y={fieldMenuAt.y}
			items={fieldMenuItems}
			onclose={() => (fieldMenuAt = undefined)}
		/>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* The corner its buttons float over (.corner-tools). */
		.root {
			position: relative;
			color: var(--color-ink);
		}
		.doc {
			min-width: 0;
		}
		/* The gutter they stand in: 24px buttons and a gap on each side, so they cover none of the
		   content. It replaces the host's right padding (hence the selector's weight over a host's
		   class); on paper the buttons are gone and the host's padding stays. */
		@media screen {
			.au-root.root:has(> .doc > :global(.corner-tools)) {
				padding-right: 2rem;
			}
		}
		/* A document that is one table and nothing else, in a host it fills (`fills`: a VS Code
		   panel, a pane of the web app), runs edge to edge: no padding, no frame. Only the toolbar
		   and the pager keep 0.5rem round their controls, so they don't touch the edge; cards, framed
		   each, keep it from the edge too. The closed search's box doesn't count as content. */
		@media screen {
			.au-root.root.fills:has(> .doc > :global(.au-table-block)):not(
					:has(
						> .doc > :global(:not(.au-table-block, .au-find-opener, .au-find))
					)
				) {
				padding: 0;
				& > .doc > :global(.au-table-block > .sized-to-table > .au-table-box) {
					border: 0;
					border-radius: 0;
				}
				/* The block's own gap below makes the room under the buttons: 0.5rem on every side. */
				&
					> .doc
					> :global(.au-table-block > .sized-to-table > .au-table-toolbar) {
					padding: 0.5rem 0.5rem 0;
				}
				/* With the 2px the table's height leaves, 0.5rem under the controls, as above them. */
				& > .doc > :global(.au-table-block > .sized-to-table > .pager-row) {
					padding: 0 0.5rem 0.375rem;
				}
				&
					> .doc
					> :global(
						.au-table-block > .sized-to-table > .au-table-box:has(> .au-cards)
					) {
					padding: 0 0.5rem 0.5rem;
				}
			}
		}
		/* The side panel never moves the document's top-left corner: beside it on the right where the
		   viewer has room for both, along the bottom where it hasn't. It stays in view as the document
		   scrolls, as tall as the scrolling box at most (`cqh`: a host's sized container, else the
		   window). */
		.root.beside {
			display: flex;
			align-items: flex-start;
			gap: 1rem;
			& > .doc {
				flex: 1;
			}
			& > :global(.au-side-panel) {
				position: sticky;
				top: 0.5rem;
				flex: none;
				width: 22rem;
				max-height: calc(100cqh - 1rem);
			}
		}
		.root.below > :global(.au-side-panel) {
			position: sticky;
			bottom: 0;
			z-index: 30;
			max-height: 50cqh;
			margin-top: 0.75rem;
			border-radius: var(--radius-lg) var(--radius-lg) 0 0;
			box-shadow: var(--shadow-lg, 0 -4px 16px rgb(0 0 0 / 0.15));
		}
		@media print {
			.root :global(.au-side-panel) {
				display: none;
			}
		}
		.note {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
			&.error {
				color: var(--color-bad);
			}
			&.caption {
				margin-bottom: 0.5rem;
			}
		}
		/* Where a jump from the editor landed. */
		:global(.au-flash) {
			animation: au-flash 1.5s ease-in-out;
		}
		/* Fades a tint in, holds it, then lets it go; no ring, so a large
		   block isn't boxed in. */
		@keyframes au-flash {
			10%,
			35% {
				background-color: color-mix(
					in oklab,
					var(--color-accent) 14%,
					transparent
				);
			}
		}
	}
</style>
