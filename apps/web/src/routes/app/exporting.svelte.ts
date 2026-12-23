import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { ask } from './ask.svelte';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import { loadLanguage, resolvedCatalog } from '@arbitrary-ui/core/i18n/index';
import {
	canCopyWithAddedFields,
	copiedAs,
	copyWithAddedFields
} from '@arbitrary-ui/core/infer/data-copy';
import { masksOf } from '@arbitrary-ui/core/input/masked-file';
import type { LogFormat } from '@arbitrary-ui/core/infer/formats/logs';
import {
	exportedPart,
	holdsMasked,
	masked
} from '@arbitrary-ui/core/infer/as-shown';
import {
	auiReads,
	selectQuery,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import {
	schemaFile,
	type SchemaBreaks
} from '@arbitrary-ui/core/infer/schema/schema-file';
import type { Combined, InputFile } from '@arbitrary-ui/core/input/combine';
import {
	namesApart,
	type TogetherFile
} from '@arbitrary-ui/core/input/open-together';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import {
	FOLDER_AUI,
	isAuiFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import { unusedEntryNotes } from '@arbitrary-ui/core/input/sidecar-options';
import { unusedFolderMaskNotes } from '@arbitrary-ui/core/input/folder-masks';
import {
	asOpened,
	comparisonFiles,
	workFilesWith,
	type WorkDoc
} from '@arbitrary-ui/core/input/work-files';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import type { ZipFile } from '@arbitrary-ui/core/input/zip';
import { downloadFile } from '@arbitrary-ui/viewer/render/download';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { toast } from '@arbitrary-ui/viewer/render/toast';
import { printPage } from '@arbitrary-ui/viewer/render/printing.svelte.ts';
import { selectOnce } from '@arbitrary-ui/viewer/render/table/query-select.svelte.ts';
import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
import type { PageOptions } from '@arbitrary-ui/viewer/export/page';
import type {
	BesideSaved,
	Workspace
} from '#web/workspace/workspace.svelte.ts';
import {
	downloadDataCopy,
	downloadPage,
	downloadWorkFiles
} from '../../export/download.ts';
import type { ExportAs } from './export-as.ts';

/** Holds several files open as one comparison: what Export > the files zips while it's unchanged. */
export interface Compared {
	/** Lists every file opened together, sidecars and those left out included. */
	files: (ReadFile | InputFile)[];
	text: string;
	auiText: string;
	/** Says which of `inputs` is where in `text` (Combined.sources): an Alt+click opens the file a value came from. */
	sources?: Combined['sources'];
	/** Lists the files combined, in the order `sources` counts them. */
	inputs?: TogetherFile[];
}

/** Holds what an export takes from the page, as it is when the export starts. */
export interface ExportedDoc {
	/** Holds the data and what lies beside it; `name` is the data's file name, `options` those shown. */
	work: WorkDoc;
	/** Holds the page's title, for an exported page and a zip's name. */
	title: string;
	/** Holds the name printed under the document. */
	printedName: string;
	/** Holds how the preview shows the document, and so how an exported page shows it. */
	settings: ViewerSettings;
	format: TextFormat;
	/** Names the aui file whose text `work.auiText` is. */
	auiName: string;
	/** Holds the data file itself, where what shows is read from its bytes. */
	original?: File;
	/** Names that file once its text was typed over: `work` then holds the typed JSON. */
	editedFrom?: string;
	/** Says which format a log is in. */
	log?: LogFormat;
	/** Says the data holds only the first items of its file, read in part. */
	part?: DocumentPart;
	/** Holds why the text doesn't read, while it is half typed. */
	error?: string;
	/** Says which masks hide nothing in it, a sentence each. */
	maskNotes?: readonly string[];
	/** Holds what goes under the reader's options: the schema's, a YAML file's comments. */
	underOptions?: AuiOptions;
	comparison?: Compared;
	/** Gives the folder the document was read from, whose files it names an exported page carries. */
	folder?: () => Promise<PageOptions['folder']>;
}

/** Holds the made schema, where it went, and which data file it describes. */
export type SchemaMade = SchemaBreaks & {
	name: string;
	/** Says where it went: written beside the data, saved to the downloads, or only into the Schema tab. */
	went: 'beside' | 'downloads' | 'tab';
	of: string;
};

/** Returns a file's bytes as read; a file read from its bytes (a sound) keeps them in `file`. */
async function zipped(f: ReadFile | InputFile): Promise<ZipFile> {
	if ('text' in f) return { name: f.name, data: f.text };
	if (f.file && !f.bytes.length)
		return { name: f.name, data: new Uint8Array(await f.file.arrayBuffer()) };
	return { name: f.name, data: f.bytes };
}

/** Exports what the page shows: as a page, a PDF, the files zipped, a copy with added fields, a schema. */
export class Exporting {
	#ws: Workspace;
	#doc: () => ExportedDoc;
	#schemaSaved: (text: string) => void;

	/** An export is running: the menu waits for it. */
	busy = $state(false);
	/** Holds the schema made last, for the bar that says where it went and what it leaves out. */
	schemaMade = $state.raw<SchemaMade>();

	/** A file of bytes can't be written back masked: zipped as it is, it would give the values away. */
	canFiles = $derived.by(() => !givesAway(this.#doc()));
	/**
	 * A copy needs text that reads: half-typed, there's only the last good rendering. It needs columns too,
	 * in a format that can be written: not a file of bytes, not text read as text.
	 */
	canFields = $derived.by(() => {
		const d = this.#doc();
		return (
			!d.error
			&& !d.original
			&& typeof d.work.value !== 'string'
			&& canCopyWithAddedFields(d.work.name)
		);
	});
	/** Holds what to say under a choice: why it is off for this document, or what it writes instead. */
	hints = $derived.by((): Partial<Record<ExportAs, string>> => {
		const d = this.#doc();
		const files = filesHint(d);
		const fields = fieldsHint(d);
		return { ...(files && { files }), ...(fields && { fields }) };
	});
	/** A schema describes one document's data: not a comparison's, a markdown text's or half-typed text's. */
	canSchema = $derived.by(() => {
		const d = this.#doc();
		return !d.error && !d.comparison && d.format !== 'markdown';
	});

	/**
	 * Exports `doc()` as it is at each export. A schema saved beside the open file goes to
	 * `schemaSaved`, for the page to read it at once.
	 */
	constructor(
		ws: Workspace,
		doc: () => ExportedDoc,
		schemaSaved: (text: string) => void
	) {
		this.#ws = ws;
		this.#doc = doc;
		this.#schemaSaved = schemaSaved;
	}

	/**
	 * Exports the document as `as` says, unless an aui file of it doesn't read. A page or a PDF of a file
	 * read in part holds that part alone, so it is asked about first.
	 */
	run(as: ExportAs) {
		if (this.#masksUnknown()) return;
		const { part } = this.#doc();
		if (part && (as === 'page' || as === 'pdf'))
			inBackground(this.#askedPart(as, part));
		else this.#start(as);
	}

	/**
	 * Says so where an aui file of the document doesn't read: its masks aren't known, so nothing of the
	 * document may be saved.
	 */
	#masksUnknown() {
		const file = unreadAui(this.#doc());
		if (file !== undefined)
			toast(t('app.exportAuiInvalid', { file }), undefined, {
				tone: 'error',
				ms: 12000
			});
		return file !== undefined;
	}

	/** Exports `as` once the reader, told how much of the file goes out, goes on. */
	async #askedPart(as: ExportAs, { shown, total }: DocumentPart) {
		const { value } = this.#doc().work;
		const n = (count: number) => formatCount(count, uiLanguage());
		const yes = await ask({
			title: t('app.exportPartTitle'),
			body: t('app.exportPartBody', {
				n: n(shown),
				count: shown,
				total: n(total)
			}),
			yes: t('app.exportPartNow')
		});
		// Not where Back opened another document while the question was open.
		if (yes && this.#doc().work.value === value) this.#start(as);
	}

	#start(as: ExportAs) {
		// The browser's print dialog saves the PDF.
		if (as === 'pdf') printPage();
		else if (as === 'files') inBackground(this.#busyWhile(this.#files()));
		else if (as === 'fields') this.#addedFields();
		else if (as === 'schema') inBackground(this.#schema());
		else inBackground(this.#busyWhile(this.#page()));
	}

	/** Marks an export running until `work` ends. */
	async #busyWhile(work: Promise<void>) {
		this.busy = true;
		try {
			await work;
		} finally {
			this.busy = false;
		}
	}

	/**
	 * Downloads the page as one HTML file that shows the document as the preview does: what the select
	 * option found, masked, and nothing else of it.
	 */
	async #page() {
		const d = this.#doc();
		const language = d.settings.language;
		// The page carries its language's words alone: they must have loaded.
		await loadLanguage(language);
		const { value, auiOptions } = d.work;
		const query = selectQuery(auiOptions, value instanceof MarkdownDoc);
		const found = query ? await selectOnce(value, query) : undefined;
		const part = exportedPart(
			value,
			auiOptions,
			[],
			found && !('error' in found) ? found.matches : undefined
		);
		const selected = part.auiOptions !== auiOptions;
		const hidden = new HiddenValues();
		hidden.add(value, masked(value, auiOptions));
		const notes = await downloadPage(
			{
				...d.settings,
				// The schema describes the whole file: the page would flag the part against it.
				...(selected && { schema: undefined, schemaFiles: undefined }),
				title: hidden.inText(d.title),
				fileName: d.printedName,
				...part,
				log: d.format === 'log',
				...(d.part && { part: d.part }),
				catalogs: { [language]: resolvedCatalog(language, this.#ws.catalogs) }
			},
			{ hidden, folder: await d.folder?.() }
		);
		warnOf([...(await this.#maskNotes(d)), ...notes]);
	}

	/**
	 * Zips the data and what lies beside it, as they are in the app now, with the files the data names
	 * by path (a markdown page's embeds and their aui files, images, songs), as Export > A page
	 * carries them: unzipped, the page reads them where it names them.
	 */
	async #files() {
		const d = this.#doc();
		const { work, title, comparison: c, folder } = d;
		if (c) {
			warnOf(await this.#maskNotes(d));
			// Files of one name keep their folders, which may say their languages.
			const names = namesApart(c.files);
			const files = await Promise.all(c.files.map(zipped));
			await downloadWorkFiles(
				title,
				comparisonFiles(
					{ ...c, files: files.map((f, i) => ({ ...f, name: names[i] })) },
					work
				)
			);
			return;
		}
		const bytes =
			d.original && new Uint8Array(await d.original.arrayBuffer());
		const { files, notes } = await workFilesWith(
			{ ...work, ...(bytes && { original: bytes }) },
			await folder?.(),
			this.#ws.textLocale
		);
		await downloadWorkFiles(title, files);
		warnOf([...(await this.#maskNotes(d)), ...notes]);
	}

	/**
	 * Says which masks hide nothing: those the preview named, a folder's entries for files that aren't there,
	 * and a folder's masks no file there has a field for.
	 */
	async #maskNotes({ maskNotes = [], work, folder, comparison }: ExportedDoc) {
		const from = await folder?.();
		const auis = from?.files.length ? (work.folderAui ?? []) : [];
		const names = from?.files.map((path) => baseName(path)) ?? [];
		// Files compared may come from several folders, whose others aren't listed.
		const [aui] = comparison ? [] : auis;
		return [
			...maskNotes,
			...auis.flatMap((f) => unusedEntryNotes(f, names)),
			...(from && aui
				? await unusedFolderMaskNotes(
						aui,
						from.files.filter((path) => !path.includes('/')),
						from.read,
						work.name,
						this.#ws.textLocale
					)
				: [])
		];
	}

	/** Exports the data again, in its format, with the columns its options add as real fields. */
	#addedFields() {
		const d = this.#doc();
		const { work, underOptions } = d;
		inBackground(this.#maskNotes(d).then(warnOf));
		const copy = copyWithAddedFields(
			work.text,
			work.name,
			work.auiOptions,
			underOptions
		);
		if (copy) downloadDataCopy(copy);
	}

	/** Asks before a schema is replaced; no too where Back opened another document while the question was open. */
	async #mayReplaceSchema(body: string): Promise<boolean> {
		const { work } = this.#doc();
		const { current } = this.#ws;
		const yes = await ask({
			title: t('app.schemaReplaceTitle'),
			body,
			yes: t('app.schemaReplaceNow')
		});
		return (
			yes && this.#ws.current === current && this.#doc().work.text === work.text
		);
	}

	/**
	 * Exports the data's JSON Schema, as `infer-schema` writes it: beside the open file, where the page
	 * reads it at once, else downloaded.
	 */
	async #schema() {
		const d = this.#doc();
		const { work } = d;
		const ws = this.#ws;
		const name = sidecarNames(work.name).schema;
		if (
			ws.current
			&& work.schema.trim()
			&& !(await this.#mayReplaceSchema(t('app.schemaReplace', { name })))
		)
			return;
		const made = checkedSchemaFile(work);
		inBackground(this.#maskNotes(d).then(warnOf));
		let beside = false;
		if (ws.current) {
			let saved: BesideSaved | boolean = await ws.saveSidecar(
				'schema',
				made.text
			);
			if (saved === 'needs-pick')
				saved = await ws.pickSidecar('schema', made.text);
			if (!saved) return;
			// Another program wrote a schema there since the file was opened.
			if (typeof saved === 'object') {
				if (!(await this.#mayReplaceSchema(t('app.schemaReplace', { name }))))
					return;
				await ws.saveSidecar('schema', made.text, saved.changed);
			}
			beside = true;
			this.#schemaSaved(made.text);
		} else
			downloadFile(name, made.text, 'application/schema+json;charset=utf-8');
		this.schemaMade = {
			...made,
			name,
			went: beside ? 'beside' : 'downloads',
			of: work.name
		};
	}

	/**
	 * Makes the data's JSON Schema in the Schema tab, asking before it replaces the one there. The tab
	 * writes it beside an open file, as it writes what is typed into it.
	 */
	async makeSchemaInTab() {
		if (this.#masksUnknown()) return;
		const d = this.#doc();
		const { work } = d;
		const name = sidecarNames(work.name).schema;
		const onDisk = !!this.#ws.current;
		if (
			work.schema.trim()
			&& !(await this.#mayReplaceSchema(
				onDisk ? t('app.schemaReplace', { name }) : t('app.schemaReplaceTab')
			))
		)
			return;
		const made = checkedSchemaFile(work);
		inBackground(this.#maskNotes(d).then(warnOf));
		this.#schemaSaved(made.text);
		// The reader watched the tab fill: a bar would only repeat it, unless it has values to point at.
		if (!onDisk && !made.breaks.length && !made.more) {
			this.schemaMade = undefined;
			return;
		}
		this.schemaMade = {
			...made,
			name,
			went: onDisk ? 'beside' : 'tab',
			of: work.name
		};
	}
}

/** Names the first aui file of `d` that doesn't read: its own, a folder's, a compared file's. */
function unreadAui({ work, auiName, comparison }: ExportedDoc) {
	return [
		{ name: auiName, text: work.auiText },
		...(work.folderAui ?? []).map((f) => ({
			name: f.path || FOLDER_AUI,
			text: f.text
		})),
		...(comparison?.files ?? [])
			.filter((f) => isAuiFile(f.name))
			.map((f) => ({
				name: f.name,
				text: 'text' in f ? f.text : f.decoded.text
			}))
	].find((f) => !auiReads(f.text))?.name;
}

/**
 * Tells whether a zip of `d`'s own bytes would hand out what a mask hides. Of a file read in part, a mask
 * may hide a value further on.
 */
function givesAway({ original, part, work }: ExportedDoc) {
	const { value, auiOptions } = work;
	return (
		!!original
		&& (holdsMasked(value, auiOptions) || (!!part && !!masksOf(auiOptions)))
	);
}

/** Says why the zip is off, or that the data goes into it as JSON. */
function filesHint(d: ExportedDoc) {
	const { work, comparison } = d;
	if (givesAway(d)) return t('app.exportZipMasked');
	if (comparison)
		return asOpened(comparison, work)
			? undefined
			: t('app.exportZipCombined');
	if (d.editedFrom) return t('app.exportZipEdited');
	// A markdown file is masked as itself, everything else as JSON.
	return !/\.json$/i.test(work.name)
		&& !(work.value instanceof MarkdownDoc)
		&& holdsMasked(work.value, work.auiOptions)
		? t('app.exportZipAsJson')
		: undefined;
}

/** Says why the copy with added columns is off, or which other format it is written in. */
function fieldsHint({ work, original, editedFrom, format, log }: ExportedDoc) {
	if (original) return t('app.exportFieldsNotWritten');
	if (typeof work.value === 'string') return t('app.exportFieldsText');
	if (editedFrom) return t('app.exportFieldsEdited');
	if (!canCopyWithAddedFields(work.name)) return undefined;
	const to = copiedAs({ format, log, value: work.value });
	if (to === 'ndjson') return t('app.exportFieldsAsLines');
	return to && t('app.exportFieldsAsJson', { format: format.toUpperCase() });
}

/** Says which files an export left out, and why: long enough to read, as the page is saved already. */
function warnOf(said: readonly string[]) {
	// The preview and the files carried may name the same mask.
	const notes = [...new Set(said)];
	if (notes.length)
		toast(notes.join(' '), undefined, {
			tone: 'warn',
			ms: 8000 + 4000 * notes.length
		});
}

/**
 * Makes the data's schema file, logging a check of the data against it that couldn't run: the schema
 * was made from this data, so only a bug in the generator or the checker stops it.
 */
function checkedSchemaFile({ value, auiOptions }: WorkDoc) {
	const made = schemaFile(value, { auiOptions });
	if (made.unchecked !== undefined)
		console.error('Schema self-check threw:', made.unchecked);
	return made;
}
