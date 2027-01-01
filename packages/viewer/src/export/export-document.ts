// Turns what a host shows of a document into what Export saves: the interactive page, the data and its
// settings zipped, a copy with the added columns. Every host whose reader clicks Export goes through here (the web
// app, the preview page's toolbar), so the masks, what is refused and what is said are the same in each. The page
// itself is made by export-page.ts, for the command line too. A host
// adds the page's code (ExportHost.runtime), the files beside the data (DocumentToExport.folder) and its way
// of saving (useSaver).
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { type Catalog } from '@arbitrary-ui/core/i18n/index';
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	holdsMasked,
	masked,
	wholeMasked
} from '@arbitrary-ui/core/infer/as-shown';
import {
	canCopyWithAddedFields,
	copiedAs,
	copyWithAddedFields
} from '@arbitrary-ui/core/infer/data-copy';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { type TextFormat } from '@arbitrary-ui/core/infer/locate';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { encodeForSave } from '@arbitrary-ui/core/input/fit-encoding';
import { masksOf } from '@arbitrary-ui/core/input/masked-file';
import { namesApart } from '@arbitrary-ui/core/input/open-together';
import {
	asOpened,
	comparisonFiles,
	workFilesWith
} from '@arbitrary-ui/core/input/work-files';
import type { ZipFile } from '@arbitrary-ui/core/input/zip';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import type { Saved } from '../render/download';
import { markdownCheck } from '../render/markdown/markdown-check.svelte';
import { checkOnce } from '../render/schema-check.svelte';
import { selectOnce } from '../render/table/query-select.svelte.ts';
import { toast } from '../render/toast';
import { downloadDataCopy, downloadPage, downloadWorkFiles } from './download';
import type { ExportAs } from './export-as';
import { withoutFonts } from './fonts';
import {
	makePage,
	partToExport,
	maskNotesOf,
	whyRefused,
	type ComparedFiles,
	type DocumentToExport,
	type PageWork
} from './export-page';
import { LinkedChoice, type FileAsker } from './linked-choice.svelte.ts';
import {
	comparedSize,
	readOnce,
	sizeOfOriginal,
	type PartOut
} from './linked-plan';
import { pack } from './page';
export { maskNotesOf } from './export-page';
export type { ComparedFiles, DocumentToExport, TextFile } from './export-page';

/** Holds what exporting takes from the host beside the document. */
export interface ExportHost {
	/** Gives the exported page's own script and styles, which `npm run build:export` builds. */
	runtime: () => Promise<{ js: string; css: string }>;
	/** Holds catalogs beyond the bundled ones. */
	catalogs?: Record<string, Catalog>;
	/** Holds the reader's locale, which an old encoding is guessed by. */
	locale?: string;
}

/** Holds what became of an export, and what to say of it once it is saved (sayNotes). */
export interface Exported {
	saved: Saved;
	notes: string[];
}

/** Lists the ways to export that write a file here; a host prints a PDF and makes a schema itself. */
export type FileExport = Extract<ExportAs, 'page' | 'files' | 'fields'>;

/** Says which of the ways to export a document has, and what to say under a choice. */
export interface ExportChoicesOf {
	can: Record<'files' | 'fields', boolean>;
	/** Says why a choice is off for this document, or what it writes instead. */
	hints: Partial<Record<ExportAs, string>>;
}

/** Works out which ways to export `d` has. */
export function exportChoicesOf(d: DocumentToExport): ExportChoicesOf {
	const files = filesHint(d);
	const fields = fieldsHint(d);
	return {
		can: {
			// A file of bytes can't be written back masked: zipped as it is, it would give the values away.
			files: !givesAway(d),
			// A copy needs columns, in a format that can be written: not a file of bytes, not text read as text.
			fields:
				!d.original
				&& typeof d.work.value !== 'string'
				&& canCopyWithAddedFields(d.work.name)
		},
		hints: { ...(files && { files }), ...(fields && { fields }) }
	};
}

/**
 * Says, near `near`, why nothing of `d` may be saved, and tells whether that is so: it or a file compared
 * doesn't read, or an aui file doesn't, so its masks aren't known.
 */
export function refusesExport(
	d: DocumentToExport,
	near?: Element | null
): boolean {
	const said = whyRefused(d);
	if (said !== undefined) toast(said, near, { tone: 'error', ms: 12000 });
	return said !== undefined;
}

/** Words the question asked before a PDF of a file read in part, which holds that part alone. */
export function partQuestion({ shown, total }: DocumentPart) {
	const n = (count: number) => formatCount(count, uiLanguage());
	return {
		title: t('app.exportPartTitle'),
		body: t('app.exportPartBody', {
			n: n(shown),
			count: shown,
			total: n(total)
		}),
		yes: t('app.exportPartNow')
	};
}

/** Runs the select option's query for a page, in a worker. */
const select: PageWork['select'] = async (value, query, auiOptions) => {
	const found = await selectOnce(value, query, auiOptions);
	return 'error' in found ? undefined : found.matches;
};

/**
 * Exports `d` as `as` says and saves it. Nothing may refuse it (refusesExport). Before a page or a zip, `asker`
 * shows what goes out and asks which linked files go along (ExportFilesDialog); `of` names the document open, whose
 * ticks it remembers.
 */
export async function exportDocument(
	as: FileExport,
	d: DocumentToExport,
	host: ExportHost,
	asker: Pick<FileAsker, 'ask' | 'ticksOf'>,
	of = d.work.name
): Promise<Exported> {
	if (as === 'fields') return fieldsExport(d, host);
	const page = as === 'page';
	const listing = checkedFolder(d).then((folder) => folder && readOnce(folder));
	// A folder that takes long to list doesn't hold the dialog up, which fills in then.
	await Promise.race([
		listing.catch(() => {}),
		new Promise((done) => setTimeout(done, LISTED_WITHIN))
	]);
	// The page's code is asked for once, by the dialog, which weighs it, or by the export.
	let code: ReturnType<ExportHost['runtime']> | undefined;
	const once = { ...host, runtime: () => (code ??= host.runtime()) };
	const part: PartOut = {
		...(page
			? await partToExport(d, { select })
			: {
					value: masked(d.work.value, d.work.auiOptions),
					auiOptions: d.work.auiOptions
				}),
		schemaOptions: d.settings.schemaOptions
	};
	// Files compared are zipped as they are, with none of those their texts name.
	const choice = new LinkedChoice(
		d,
		page || !d.comparison ? listing : Promise.resolve(undefined),
		{
			part,
			page,
			ticks: asker.ticksOf(of),
			weight: () => weightOf(page, d, part, once)
		}
	);
	if (!(await asker.ask(choice))) return { saved: 'cancelled', notes: [] };
	await choice.looked;
	const folder = await listing;
	const going = folder && {
		...folder,
		linked: choice.going,
		unticked: choice.unticked
	};
	const ready = { ...d, folder: () => Promise.resolve(going) };
	return page ? pageExport(ready, once) : zipExport(ready, once);
}

/** Waits this long, in milliseconds, for a folder to be listed before the dialog shows. */
const LISTED_WITHIN = 100;

/** Gives about how much an export weighs without the files that go along: the page's code and styles, and the data. */
async function weightOf(
	page: boolean,
	d: DocumentToExport,
	part: PartOut,
	host: ExportHost
): Promise<number> {
	const { work, original, comparison } = d;
	if (!page && comparison) return comparedSize(comparison);
	const packed = async (text: string) => ((await pack(text)).length * 3) / 4;
	// A page holds the rows read, or what the select option found, not the file.
	const cut = page && (d.part || part.selected);
	const size = cut
		? await packed(stringify(part.value) ?? '')
		: (sizeOfOriginal(original) ?? (await packed(work.text)));
	if (!page) return size;
	const { js, css } = await host.runtime();
	// The few fonts a page keeps of them weigh little.
	const [code, styles] = await Promise.all([pack(js), pack(withoutFonts(css))]);
	return code.length + styles.length + (size * 4) / 3;
}

/** Gives the folder of `d` with the check that keeps a linked markdown file from freezing this page. */
async function checkedFolder(d: DocumentToExport) {
	const folder = await d.folder?.();
	return (
		folder && {
			...folder,
			readable: (text: string, path: string) =>
				markdownCheck.readable(text, path)
		}
	);
}

/** Says, near `near`, what an export left out and why: long enough to read, as the file is saved already. */
export function sayNotes(said: readonly string[], near?: Element | null) {
	// The preview and the files carried may name the same mask.
	const notes = [...new Set(said)];
	if (notes.length)
		toast(notes.join(' '), near, {
			tone: 'warn',
			ms: 8000 + 4000 * notes.length
		});
}

/**
 * Saves the page as one HTML file that shows the document as the preview does: what the select
 * option found, masked, and nothing else of it.
 */
const pageExport = (d: DocumentToExport, host: ExportHost): Promise<Exported> =>
	makePage(
		d,
		{
			select,
			check: checkOnce,
			catalogs: host.catalogs,
			locale: host.locale
		},
		(source, o) => downloadPage(host.runtime, source, o)
	);

/**
 * Zips the data and what lies beside it, as they are in the preview now, with the files the data names
 * by path (a markdown page's embeds and their aui files, images, songs), as an exported page
 * carries them: unzipped, the page reads them where it names them.
 */
async function zipExport(
	d: DocumentToExport,
	host: ExportHost
): Promise<Exported> {
	const { work, title, comparison: c } = d;
	const folder = await d.folder?.();
	if (c) {
		// Files of one name keep their folders, which may say their languages.
		const names = namesApart(c.files);
		const files = await Promise.all(c.files.map(zipped));
		const saved = await downloadWorkFiles(
			title,
			comparisonFiles(
				{ ...c, files: files.map((f, i) => ({ ...f, name: names[i] })) },
				work
			)
		);
		return { saved, notes: await maskNotesOf(d, folder, host.locale) };
	}
	const bytes =
		d.original instanceof Blob
			? new Uint8Array(await d.original.arrayBuffer())
			: d.original;
	const { files, notes } = await workFilesWith(
		{ ...work, ...(bytes && { original: bytes }) },
		folder,
		host.locale
	);
	const encoded = inOwnEncoding(files, d);
	const saved = await downloadWorkFiles(title, encoded.files);
	return {
		saved,
		notes: [
			// Found only by writing it: a CSV with quotes out of place.
			...(files[0].name !== work.name && !filesHint(d)
				? [t('app.exportZipAsJson')]
				: []),
			...encoded.notes,
			...(await maskNotesOf(d, folder, host.locale)),
			...notes
		]
	};
}

/** Saves the data again, in its format, with the columns its options add as real fields. */
async function fieldsExport(
	d: DocumentToExport,
	host: ExportHost
): Promise<Exported> {
	const { work, underOptions } = d;
	const copy = copyWithAddedFields(
		work.text,
		work.name,
		work.auiOptions,
		underOptions
	);
	if (!copy) return { saved: 'cancelled', notes: [] };
	const saved = await downloadDataCopy(copy);
	return {
		saved,
		notes: await maskNotesOf(d, await d.folder?.(), host.locale)
	};
}

/**
 * Writes the data file among `files` in the encoding it was read in, as saving it would. Where that lacks a
 * character typed since, it stays UTF-8, and `notes` says so.
 */
function inOwnEncoding(
	files: ZipFile[],
	{ work: { name }, textFile }: DocumentToExport
): { files: ZipFile[]; notes: string[] } {
	const own = files.find((f) => f.name === name);
	if (!textFile || typeof own?.data !== 'string') return { files, notes: [] };
	const saved = encodeForSave(own.data, { name, ...textFile });
	if (!saved.bytes)
		return {
			files,
			notes: [
				t('app.exportZipUtf8', {
					file: name,
					encoding: saved.encoding,
					char: saved.missing
				})
			]
		};
	const data = saved.bytes;
	return {
		files: files.map((f) => (f === own ? { name, data } : f)),
		notes: []
	};
}

/** Returns a file's bytes as read; a file read from its bytes (a sound) keeps them in `file`. */
async function zipped(f: ComparedFiles['files'][number]): Promise<ZipFile> {
	if ('text' in f)
		return { name: f.name, data: (await f.bytesOf?.()) ?? f.text };
	if (f.file && !f.bytes.length)
		return { name: f.name, data: new Uint8Array(await f.file.arrayBuffer()) };
	return { name: f.name, data: f.bytes };
}

/**
 * Tells whether a zip of `d`'s own bytes would hand out what a mask hides. Of a file read in part, a mask
 * may hide a value further on.
 */
function givesAway({ original, part, work }: DocumentToExport) {
	const { value, auiOptions } = work;
	return (
		!!original
		&& (holdsMasked(value, auiOptions) || (!!part && !!masksOf(auiOptions)))
	);
}

/** Says why the zip is off, or that the data goes into it as JSON. */
function filesHint(d: DocumentToExport) {
	const { work, comparison } = d;
	if (givesAway(d)) return t('app.exportZipMasked');
	if (comparison)
		return asOpened(comparison, work) ? undefined : t('app.exportZipCombined');
	if (d.editedFrom) return t('app.exportZipEdited');
	return !/\.json$/i.test(work.name)
		&& !(work.value instanceof MarkdownDoc)
		&& (NOT_WRITTEN.has(d.format)
			|| d.format === 'log'
			|| wholeMasked(work.auiOptions))
		&& holdsMasked(work.value, work.auiOptions)
		? t('app.exportZipAsJson')
		: undefined;
}

/** Lists the formats data can't be written back in with its masks: it goes into the zip as JSON. */
const NOT_WRITTEN: ReadonlySet<TextFormat> = new Set(['xml', 'toml', 'jwt']);

/** Says why the copy with added columns is off, or which other format it is written in. */
function fieldsHint(d: DocumentToExport) {
	const { work, original, editedFrom, format } = d;
	if (original) return t('app.exportFieldsNotWritten');
	if (typeof work.value === 'string') return t('app.exportFieldsText');
	if (editedFrom) return t('app.exportFieldsEdited');
	if (!canCopyWithAddedFields(work.name)) return undefined;
	const to = copiedAs({ format, value: work.value });
	if (to === 'ndjson') return t('app.exportFieldsAsLines');
	return to && t('app.exportFieldsAsJson', { format: format.toUpperCase() });
}
