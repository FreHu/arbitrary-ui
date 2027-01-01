import type { NotEditable } from './render/edit-mode.svelte.ts';
import type { Catalog } from '@arbitrary-ui/core/i18n/index';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { OwnKeys } from '@arbitrary-ui/core/infer/column-names';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import type { RenamedLine } from '@arbitrary-ui/core/infer/waiting-renames';
import type {
	AuiFileUsed,
	UnusedMask
} from '@arbitrary-ui/core/input/sidecar-options';
import type { NamedToken } from '@arbitrary-ui/core/input/token-note';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import type { DocumentPart, NotShown } from '@arbitrary-ui/core/plugins';
import type {
	FilesBeside,
	LocalFile,
	Paging,
	RulesFrom,
	WebMedia
} from './render/context';
import type { LinkPlaces, OpenLink } from './render/links';
import type { DocumentView } from './render/views';
import type { DocumentReader } from './document/read';
import type { ViewStatus } from './document/view-status.svelte';
import type { BrandWarning } from './brand-license';
import type { SchemaLoad } from '@arbitrary-ui/core/input/schema-note';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type { ComparedFiles, TextFile } from './export/export-document';

/** Describes how to show a document, whatever its text. */
export interface ViewerSettings {
	auiOptions: AuiOptions;
	/** Holds them without what the folder's `aui.json` says (documentOptions), where that says something. */
	ownOptions?: AuiOptions;
	/** Lists the aui files options come from, each with how many it sets (auiFilesUsed): named when more than one. */
	auiFiles?: readonly AuiFileUsed[];
	/** Lists the options the document's own aui file sets (ownKeys): one that names nothing here is said. */
	ownKeys?: OwnKeys;
	/** Holds the aui file a comparison's rules come from, and how many it holds. */
	rulesFrom?: RulesFrom;
	/** Holds what the document's JSON Schema says, under `options`. */
	schemaOptions?: AuiOptions;
	/** Holds the JSON Schema's text, which values are checked against and flagged where they break it. */
	schema?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder (schemaFiles). */
	schemaFiles?: Record<string, string>;
	format: Omit<FormatOptions, 'now' | 'onclock' | 'linkAsWords'>;
	/**
	 * Lists the words that mean a missing value in a table's column of numbers or dates (a CSV's `NULL`,
	 * `NA`); unset, core's MISSING_WORDS.
	 */
	missing?: readonly string[];
	/** Holds how the reader wants tables paged; unset, each table's own default and both controls. */
	paging?: Paging;
	/** Holds a theme's CSS, one the reader chose. */
	theme: string;
	/** Holds the CSS that comes with the document: what it names on the web waits for the reader's answer, whatever sites they allowed. */
	css: string;
	/** Holds the CSS of whoever shows the document, after the document's own: the page around the tag, `--css`. It loads from the sites allowed. */
	hostCss?: string;
	/** Holds the UI's language, and catalogs beyond the bundled ones. */
	language: string;
	catalogs?: Record<string, Catalog>;
	/** Picks light or dark; unset follows the reader's device. */
	colorScheme?: 'light' | 'dark';
	/** Picks the fonts: `system` is the reader's own fonts, and an exported page then carries none for its text. Unset: Inter and JetBrains Mono. */
	fonts?: Fonts;
	/** Picks the text size. Unset: the page's own size. */
	textSize?: TextSize;
	/** Picks how wide a markdown page runs. Unset: a column in the middle. */
	pageWidth?: PageWidth;
	/**
	 * Sets the small line under the document: unset, the product's name linking to the web app; `false`,
	 * none. The host's to set, never the document's: an option lives beside the data, where anyone can
	 * change it. mountViewer shows it only under a valid `licenseKey` (brand-license.ts); a host
	 * built in this repository uses mountOwnViewer, which takes no brand options and draws no line.
	 */
	brand?: Brand | false;
	/**
	 * Names the company whose valid license key the host holds: the product's own line reads
	 * "Arbitrary UI · <licensee>". Unset: "Arbitrary UI". The host checks the key (core's
	 * `checkLicenseKey`); mountViewer sets it from `licenseKey` alone. A host's own brand line shows as it is.
	 */
	licensee?: string;
}

export type Fonts = 'app' | 'system';

/** Lists the text's sizes against the page's own (the browser's, or VS Code's editor's): every size scales with it. */
export const TEXT_SIZES = ['small', 'default', 'large', 'larger'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/**
 * Lists how wide a markdown page runs: its text and tables in a column of a readable width in the
 * middle, or across the whole page, where a wide table has the room.
 */
export const PAGE_WIDTHS = ['column', 'full'] as const;
export type PageWidth = (typeof PAGE_WIDTHS)[number];

/** Credits who made what shows the document: a name, and where it links (http or https only). */
export interface Brand {
	text: string;
	link?: string;
}

/** Describes one change to the document's text: the characters from `start` to `end` become `text`. */
export interface TextChange {
	start: number;
	end: number;
	text: string;
	/** Holds what the range holds now, for the host to check against its own text before it writes. */
	was: string;
	/**
	 * Holds the text the change was made on, which the places count in. A host puts the change into its own text,
	 * which may be another by now, with `changedText` (core's text-shift.ts), and writes nothing where that gives
	 * undefined.
	 */
	of: string;
	/** Holds the row the change is in, in `of` (core's rowAround): `rangeAfter` finds the place where all of it still is. */
	row?: TextRange;
	/** Says it is what the reader has typed so far in a field still open (`asTyped`). */
	live?: true;
	/**
	 * Says it takes the place of the `live` change before it, which `of` is the text without: the host takes that one
	 * back and makes this one, for undo to have one step for a field. With `text` as `was`, it only takes it back.
	 */
	over?: true;
}

/**
 * Holds what an export takes of the files a document was read from, beyond how it shows: their text as
 * written, which says whether every mask is known.
 */
export interface DocumentFiles {
	/** Holds the text of the document's own aui file, empty where there is none. */
	auiText: string;
	/** Names that file, where it isn't the one named after the data. */
	auiName?: string;
	folderAui?: readonly FolderAui[];
	/** Titles the document where no file names it: several compared, `a + b`. */
	title?: string;
	comparison?: ComparedFiles;
}

/** Describes what a viewer shows: the text as opened, and how to show it. */
export interface ViewerDoc extends ViewerSettings {
	text: string;
	/**
	 * Holds the license key `brand` needs, for mountViewer to check (brand-license.ts): without a valid
	 * one the line stays the product's own, and the console says so.
	 */
	licenseKey?: string;
	/**
	 * Holds the document already read (a file read from its bytes), shown as it is, `text` unread. Alt+click
	 * and the cursor still point into `text`.
	 */
	value?: unknown;
	/**
	 * Reads the text in place of the viewer's own reader, for a host that has read it already (for a list of
	 * documents): the same text under the same options isn't read twice. Each document needs one of its own.
	 */
	reader?: DocumentReader;
	/** Holds what the host points out about keys, each marked beside its key. */
	keyNotes?: { path: Path; text: string }[];
	/** Says `value` holds only the first items of its file (a big Parquet file), for a strip that says so. */
	part?: DocumentPart;
	/** Holds the file's own bytes, where `value` was read from them, for an export to hand over. */
	original?: Uint8Array;
	/** Holds the text file as read, where the host reads its bytes, for a zip to keep its encoding. */
	textFile?: TextFile;
	/** Holds why the file doesn't read, its document only saying so: nothing is exported of it. */
	readError?: string;
	/** Lists the files compared that are tokens (Together.tokens): what they are worth shows above them. */
	tokens?: readonly NamedToken[];
	/** Marks a file whose bytes are another kind than its name says (ReadFile.misnamed). */
	misnamed?: boolean;
	/** Says what of a workbook `value` leaves out (ReadFile.leftOut), for a strip that names it. */
	leftOut?: NotShown;
	/** Holds what an export takes of the files the document was read from; unset, the toolbar's Export is off. */
	files?: DocumentFiles;
	/** Reads the whole file and shows it, for a host that can: the strip then offers Read all. */
	readWhole?: () => void;
	/**
	 * Says where `schema` was read (SchemaRead.schemaPath); `alone`, that the host reads nothing beside the
	 * file. Set, the viewer says when the schema the text names isn't applied; unset, the page's author
	 * decides what is checked, and nothing is said.
	 */
	schemaFrom?: {
		path?: string;
		alone?: boolean;
		/** Says what became of each schema on the web, for a host that loads them. */
		loads?: Record<string, SchemaLoad>;
		/** Loads the one at `url`, asking first; the host then gives the document again. */
		load?: (url: string) => void;
	};
	/** Holds the file's name, when there is one: a `.md` file reads as markdown, and only by its name. */
	name?: string;
	/**
	 * Names the data open, for a host that tells it apart by more than `name`: new data that doesn't
	 * read shows nothing, not the data before, and asks about images from the web again. What the reader
	 * did in the view stays while `name` does (Viewer.svelte). Unset, `name` names the data.
	 */
	document?: string;
	/**
	 * Holds what the file states about how it shows, read from its bytes (a workbook's number formats):
	 * under the text's own comments, the schema's options and the reader's.
	 */
	fileOptions?: AuiOptions;
	/**
	 * Changes the document's text, for a host that can write it: values are then edited in place while
	 * `editing` is on. Resolves to what went wrong, said under the field, or undefined once the text is
	 * written; the host then gives the viewer the new text.
	 */
	writeText?: (change: TextChange) => Promise<string | undefined>;
	/**
	 * Says that saving writes the whole text over the file, and so over the lines another program added since it was
	 * read. Values of JSON lines, which programs add to while you read them, then can't be changed in place.
	 */
	savesOver?: boolean;
	/**
	 * Has what is typed in a field go into the text as the reader pauses (TextChange's `live`), for a host whose
	 * document is unsaved from then on, as in a text editor. The host gives the viewer no new text for those
	 * changes: the page stays as it is around the field. `settled` says that the last one stays as it is, the field
	 * closed.
	 */
	asTyped?: { settled: () => void };
	/**
	 * Says a column or a markdown block was renamed in the document's text, once that is written: for
	 * the host to follow it through the document's aui file, whose options name it (core's waiting-renames.ts).
	 */
	renamed?: (r: Renamed, line: RenamedLine) => void;
	/** The reader turned editing on: a click on a table's cell opens it as a field. Needs `writeText`. */
	editing?: boolean;
	/** Marks the aui file as not JSON: Save view can't write into it, and nothing saves at once. */
	auiInvalid?: boolean;
	/**
	 * Writes what the reader changed in the view into this document's aui file, for a host that
	 * can (Save view). `always`: the reader also chose to save such changes at once from now on, for
	 * every file. The viewer draws no button for it: it is called by a View button the host draws
	 * from `ViewerHost.viewStatus`, or by itself where `savesView` is on.
	 */
	saveView?: (edits: AuiEdit[], always?: boolean, atOnce?: boolean) => void;
	/**
	 * Lists what the files beside the data say wrong, by file, named above the document; unset for a
	 * host that says it itself.
	 */
	fileProblems?: readonly SkippedFile[];
	/** Opens one of `auiFiles` (the View menu lists them), at its `files` entry when it names one; for a host that can. */
	openAui?: (file: AuiFileUsed) => void;
	/**
	 * Names the aui file Save view writes into, where it isn't the one named after `name`: a
	 * comparison's rules file. Unset for a comparison, the host asks which file keeps them.
	 */
	auiName?: string;
	/** The reader chose to save table changes at once: `saveView` is called without asking, with `atOnce`. */
	savesView?: boolean;
	/**
	 * Holds the reader's choice to load media from the web, which the host keeps (see
	 * WebMedia); unset, each asks.
	 */
	webMedia?: WebMedia;
	/**
	 * Picks the preview (unset), or the outline or structure, for a host without panes that offers them
	 * (see ViewPicker): the outline follows `reveal` and Alt+click as the preview does.
	 */
	view?: DocumentView;
}

/** Describes what a viewer asks of whatever hosts it: a page, a webview, an editor. */
export interface ViewerHost {
	/**
	 * Receives an Alt+click on a value: where it sits in the document's text, for a host that has the text in
	 * an editor to select there, and its path, for a host that made the text from other files (a
	 * comparison). The range is unset for a value the text doesn't have (a converted column's).
	 * Without it the click does nothing.
	 */
	showInSource?(range: TextRange | undefined, path: Path): void;
	/**
	 * Reads a file by its path from the document as written in the data (`clips/intro.mp3`,
	 * `../assets/logo.png`, `/img/a.png` from the folder the reader opened), for a host with the
	 * document's folder; the host resolves it with core's `folderPath`, refusing what lies out of
	 * that folder. The data's links to sounds and images then show them. Without it they stay paths.
	 */
	localFile?: LocalFile;
	/**
	 * Tells that the data was opened by itself, in a host that can open the folder it is in: what it names
	 * beside it is missing for want of that folder, and the page says so.
	 */
	openedAlone?: boolean;
	/**
	 * Lists the files at and below the document's folder the viewer reads, by their paths from it,
	 * for a host with the document's folder (core's filesBelow): `/embed` in the markdown field offers
	 * them. Without it, the path is typed.
	 */
	filesBeside?: FilesBeside;
	/**
	 * Says what each of `hrefs`, links as the document writes them, leads to, without opening or reading it (core's
	 * `placesOfLinks`): the structure of a markdown file lists which files are missing, and opens those that are
	 * documents. A link that starts with `/` is from the folder the reader opened, as `localFile`'s paths are. Undefined,
	 * and without it, nothing is known of them: none is called missing.
	 */
	linkPlaces?: LinkPlaces;
	/**
	 * Opens a file a link in the document names by its path (`setup.md#install`), for a host with
	 * the document's folder; the host follows it with core's `followLink` and says what it did,
	 * which the viewer tells the reader when the file stayed shut. Without it the browser follows
	 * the link.
	 */
	openLink?: OpenLink;
	/** The viewer is all the host's window shows (a VS Code panel): no button to fill the window with the document. */
	fillsWindow?: boolean;
	/**
	 * Every change is in the file as soon as it is written: Ctrl+S has a field that is open write its text, and
	 * is then done. Unset, it goes on to the host, which saves.
	 */
	savesAtOnce?: boolean;
	/**
	 * Saves the changes on Ctrl+S, for a host that holds them until then: what is typed in an open field is written
	 * first. The browser's own Save never opens then, with Edit off too, when the key does nothing.
	 */
	save?(): void;
	/**
	 * Receives what the host's View button shows (ViewMenu): whether the view is unsaved, the aui
	 * files the options come from. Set, the viewer doesn't name those files above the document.
	 */
	viewStatus?: ViewStatus;
	/**
	 * Is told whether the document's values can be changed in place: the host writes its text
	 * (`writeText`), and it reads as a format whose values are written (core's editsInPlace); where it
	 * can't, why. For a host whose Edit shows outside the viewer.
	 */
	canEdit?(on: boolean, why?: NotEditable): void;
	/** Says why the license key let `brand` through only in part or not at all, for mountViewer. Unset: the console says it in mountViewer's words. */
	brandWarning?(w: BrandWarning): void;
	/**
	 * Hears of the masks that hide nothing, for a page whose readers can't mend its options. Unset, the
	 * viewer names each above the document.
	 */
	maskWarning?(masks: readonly UnusedMask[]): void;
}
