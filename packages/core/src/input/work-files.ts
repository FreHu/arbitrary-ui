import { type AuiOptions } from '../infer/aui';
import { stringify } from '../infer/json';
import { masked, wholeMasked } from '../infer/as-shown';
import { MarkdownDoc } from '../infer/markdown';
import { writtenMasked } from '../infer/masked-text';
import { carriedFiles, carriedNotes } from './carried-files';
import { HiddenValues } from './hidden-values';
import type { ReadBytes } from './masked-file';
import type { FolderAui } from './read-beside';
import { dataStem, FOLDER_AUI, sidecarNames } from './sidecar';
import { extensionStart } from './file-name';
import type { ZipFile } from './zip';

/** Holds a document in the app: the data's text and what lies beside it. */
export interface WorkDoc {
	/** Holds the data file's name, `orders.csv`. */
	name: string;
	text: string;
	/** Holds the data as read, for masking. */
	value: unknown;
	/** Holds the options that apply, the schema's included: they say what is masked. */
	auiOptions: AuiOptions;
	/** Holds the aui file, CSS and schema tabs' text, as written. */
	auiText: string;
	css: string;
	schema: string;
	/** Holds the files the schema's `$ref`s reach, by path from the data's folder. */
	schemaFiles: Record<string, string>;
	/** Holds the `aui.json` of the data's folder, when it has one. */
	folderAui?: readonly FolderAui[];
}

/**
 * Builds the files to hand over for someone to keep working on: the data and its aui file, CSS and
 * schema, under the names the app finds them by, and its folder's `aui.json` beside them, each as
 * written, so no wording is lost to merging them. Data a `mask` option covers goes masked, as JSON, a markdown
 * file as itself; otherwise as written. What lies beside it goes without the values the masks hide,
 * those in `hidden` among them.
 */
export function workFiles(
	doc: WorkDoc,
	hidden = new HiddenValues()
): ZipFile[] {
	const { name, data } = maskedWork(doc, hidden);
	const side = sidecarNames(name);
	const whole = wholeMasked(doc.auiOptions);
	// Its other options and its schemas tell what a document hidden whole holds.
	if (whole)
		return [
			{ name, data },
			{
				name: side.aui,
				data: `${stringify(hidden.inOptions(whole), '\t')}\n`
			},
			{ name: side.css, data: hidden.inText(doc.css) }
		].filter((f) => f.data.trim());
	const folder = doc.folderAui?.[0];
	const aui = (text: string) => hidden.inAuiText(text) ?? '';
	const schema = (text: string) => hidden.inSchemaText(text) ?? '';
	const files: ZipFile[] = [
		{ name, data },
		{ name: side.aui, data: aui(doc.auiText) },
		{ name: side.css, data: hidden.inText(doc.css) },
		{ name: side.schema, data: schema(doc.schema) },
		...(folder ? [{ name: FOLDER_AUI, data: aui(folder.text) }] : []),
		...Object.entries(doc.schemaFiles).map(([path, text]) => ({
			name: path,
			data: schema(text)
		}))
	];
	const seen = new Set<string>();
	return files.filter(
		(f) =>
			(typeof f.data !== 'string' || f.data.trim())
			&& !seen.has(f.name)
			&& seen.add(f.name)
	);
}

/** Writes the data with its masks applied, and adds what they hid to `hidden`. */
function maskedWork(
	{ name, text, value, auiOptions }: WorkDoc,
	hidden: HiddenValues
): { name: string; data: string; value: unknown } {
	const shown = masked(value, auiOptions);
	hidden.addFields(auiOptions);
	if (shown === value) return { name, data: text, value };
	hidden.add(value, shown);
	return value instanceof MarkdownDoc && shown instanceof MarkdownDoc
		? { name, data: writtenMasked(text, value, shown), value: shown }
		: {
				name: `${dataStem(name)}.json`,
				data: `${stringify(shown, 2)}\n`,
				value: shown
			};
}

/**
 * Builds what workFiles does, with the files of `folder` the data names by path (a markdown page's embeds
 * and their aui files, images, songs) as an exported page carries them (carriedFiles): unzipped, the page
 * reads them where it names them. `notes` says which stay behind, and why.
 */
export async function workFilesWith(
	doc: WorkDoc,
	folder: { files: readonly string[]; read: ReadBytes } | undefined,
	locale?: string
): Promise<{ files: ZipFile[]; notes: string[] }> {
	if (!folder?.files.length) return { files: workFiles(doc), notes: [] };
	const hidden = new HiddenValues();
	const { data, value } = maskedWork(doc, hidden);
	const carried = await carriedFiles(
		[data, doc.auiText],
		folder.files,
		folder.read,
		{ value, auiOptions: doc.auiOptions, hidden, locale }
	);
	const files = workFiles(doc, hidden);
	const zipped = new Set(files.map((f) => f.name));
	for (const [name, { bytes }] of carried.files)
		if (!zipped.has(name)) files.push({ name, data: bytes });
	return { files, notes: carriedNotes(carried) };
}

/** Holds several files opened as one comparison: the files, and the text and options combining them made. */
export interface Comparison {
	/** Holds every file opened together, sidecars included, as read. */
	files: ZipFile[];
	text: string;
	auiText: string;
}

/**
 * Builds what to hand over of a comparison: the files compared, each with the sidecars opened beside
 * it, for someone to open together again. Once the data, options or CSS were changed, or a `mask`
 * hides something, the files no longer say what is shown: then the combined document, as
 * {@link workFiles} writes it.
 */
export function comparisonFiles(c: Comparison, doc: WorkDoc): ZipFile[] {
	const asOpened =
		doc.text === c.text
		&& doc.auiText === c.auiText
		&& !doc.css.trim()
		&& masked(doc.value, doc.auiOptions) === doc.value;
	if (!asOpened) return workFiles(doc);
	// Two files of one name from different folders: the second becomes `name (2).json`.
	const seen = new Map<string, number>();
	return c.files.map((f) => {
		const n = (seen.get(f.name) ?? 0) + 1;
		seen.set(f.name, n);
		if (n === 1) return f;
		const at = extensionStart(f.name);
		return { ...f, name: `${f.name.slice(0, at)} (${n})${f.name.slice(at)}` };
	});
}
