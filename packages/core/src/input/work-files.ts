import { type AuiOptions } from '../infer/aui';
import { stringify } from '../infer/json';
import { numberRepeats } from '../infer/formats/csv';
import { masked, wholeMasked } from '../infer/as-shown';
import { MarkdownDoc } from '../infer/markdown';
import { writtenMasked } from '../infer/masked-text';
import { webAddress } from '../infer/schema/schema-refs';
import {
	carriedFiles,
	carriedNotes,
	embeddedValues,
	type Carried,
	type CarryingDocument
} from './carried-files';
import { folderAuiFor, type GoingFile } from './folder-aui-out';
import { HiddenValues } from './hidden-values';
import type { ReadBytes } from './text-in';
import { maskedText, masksOf, optionsBeside } from './masked-file';
import type { FolderAui } from './read-beside';
import { companionName, dataStem, FOLDER_AUI, sidecarNames } from './sidecar';
import { readLoosely } from '../infer/aui-edit';
import { FolderFiles } from './document-files';
import { extensionStart } from './file-name';
import { optionFiles } from './option-files';
import type { ZipFile } from './zip';

/** Holds a document in the app: the data's text and what lies beside it. */
export interface WorkDoc {
	/** Holds the data file's name, `orders.csv`. */
	name: string;
	text: string;
	/** Holds the data file's own bytes, for one read from them: they go out, as `text` is not the file. */
	original?: Uint8Array;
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
 * schema, under the names the app finds them by, each as written, so no wording is lost to merging them. Its folder's
 * `aui.json` goes beside them with only what applies to the files that go (folderAuiFor), `carried` and what the data embeds of it among them. Data a `mask` option covers goes masked in its own format,
 * or as JSON where that can't be written back (maskedText); otherwise as written, a file read from its bytes as those. Its options go
 * without the values the masks hide, those in `hidden` among them.
 */
export function workFiles(
	doc: WorkDoc,
	hidden = new HiddenValues(),
	carried?: Pick<Carried, 'files' | 'data'> & Pick<GoingFile, 'embedded'>
): ZipFile[] {
	const { name, data, value } = maskedWork(doc, hidden);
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
			{ name: side.css, data: doc.css }
		].filter(hasContent);
	const folder = doc.folderAui?.[0];
	const aui = (text: string) => hidden.inAuiText(text) ?? '';
	const beside = [...(carried?.data ?? [])].flatMap(([path, f]) =>
		path.includes('/') ? [] : [f]
	);
	const folderText =
		folder
		&& folderAuiFor(
			aui(folder.text),
			[
				{
					name: doc.name,
					goesAs: name,
					value,
					auiOptions: doc.auiOptions,
					embedded: carried?.embedded
				},
				...beside
			],
			(schema) =>
				!!webAddress(schema)
				|| Object.hasOwn(doc.schemaFiles, schema)
				|| !!carried?.files.has(schema)
		);
	const files: ZipFile[] = [
		{ name, data },
		{ name: side.aui, data: aui(doc.auiText) },
		{ name: side.css, data: doc.css },
		{ name: side.schema, data: doc.schema },
		...(folderText === undefined
			? []
			: [{ name: FOLDER_AUI, data: folderText }]),
		// One from the web has its address in the schema, not a place beside it.
		...Object.entries(doc.schemaFiles)
			.filter(([path]) => !webAddress(path))
			.map(([path, text]) => ({ name: path, data: text }))
	];
	const seen = new Set<string>();
	return files.filter(
		(f) => hasContent(f) && !seen.has(f.name) && seen.add(f.name)
	);
}

/** Tells whether a file says anything: a tab left empty is no file. */
const hasContent = ({ data }: ZipFile) =>
	typeof data !== 'string' || !!data.trim();

/** Writes the data with its masks applied, and adds what they hid to `hidden`. */
function maskedWork(
	{ name, text, original, value, auiOptions }: WorkDoc,
	hidden: HiddenValues
): { name: string; data: string | Uint8Array; value: unknown } {
	const shown = masked(value, auiOptions);
	hidden.addFields(auiOptions);
	const asWritten = { name, data: original ?? text, value };
	if (!masksOf(auiOptions)) return asWritten;
	if (shown === value && (original || value instanceof MarkdownDoc))
		return asWritten;
	hidden.add(value, shown);
	if (value instanceof MarkdownDoc && shown instanceof MarkdownDoc)
		return { name, data: writtenMasked(text, value, shown), value: shown };
	// Masked whole, the data is one text: no format of its own holds it.
	const own =
		original || (shown !== value && wholeMasked(auiOptions))
			? undefined
			: maskedText(name, text, value, auiOptions);
	if (own) {
		hidden.add(own.read, own.shown);
		return { name, data: own.text, value: own.shown };
	}
	return {
		name: `${dataStem(name)}.json`,
		data: `${stringify(shown, 2)}\n`,
		value: shown
	};
}

/**
 * Builds what workFiles does, with the files of `folder` the data shows or links to (a markdown page's embeds
 * and their aui files, images, songs) as an exported page carries them (carriedFiles): unzipped, the page
 * reads them where it shows them. `notes` says which stay behind, and why. Throws as carriedFiles does.
 */
export async function workFilesWith(
	doc: WorkDoc,
	folder:
		| ({ files: readonly string[]; read: ReadBytes } & Pick<
				CarryingDocument,
				'linked' | 'readable'
		  >)
		| undefined,
	locale?: string
): Promise<{ files: ZipFile[]; notes: string[] }> {
	if (!folder?.files.length) return { files: workFiles(doc), notes: [] };
	const hidden = new HiddenValues();
	const { data, value } = maskedWork(doc, hidden);
	const carried = await carriedFiles([], folder.files, folder.read, {
		value,
		auiOptions: doc.auiOptions,
		named: optionFiles(
			readLoosely(doc.auiText),
			'',
			new FolderFiles(folder.files)
		),
		linked: folder.linked,
		readable: folder.readable,
		hidden,
		locale,
		holds: [doc.name]
	});
	const embedded = doc.folderAui?.length
		? await embeddedValues(value, '', carried.files, {
				optionsOf: async (path) =>
					(await optionsBeside(path, folder.read)).auiOptions,
				locale
			})
		: undefined;
	const files = workFiles(doc, hidden, { ...carried, embedded });
	const zipped = new Set(files.map((f) => f.name));
	for (const [name, { bytes }] of carried.files)
		if (!zipped.has(name)) files.push({ name, data: bytes });
	// What joined the document of a file of bytes (a song's lyrics) isn't in the bytes.
	const companion = typeof data !== 'string' && companionName(doc.name);
	if (companion && !zipped.has(companion) && folder.files.includes(companion)) {
		const bytes = await folder.read(companion);
		if (bytes) files.push({ name: companion, data: bytes });
	}
	return { files, notes: carriedNotes(carried) };
}

/** Holds several files opened as one comparison: the files, and the text and options combining them made. */
export interface Comparison {
	/** Holds every file opened together, sidecars included, as read. */
	files: ZipFile[];
	text: string;
	auiText: string;
}

/** Tells whether a comparison still shows what its files hold, so they are what to hand over. */
export const asOpened = (
	c: Pick<Comparison, 'text' | 'auiText'>,
	doc: WorkDoc
) =>
	doc.text === c.text
	&& doc.auiText === c.auiText
	&& !doc.css.trim()
	&& masked(doc.value, doc.auiOptions) === doc.value;

/**
 * Builds what to hand over of a comparison: the files compared, each with the sidecars opened beside
 * it, for someone to open together again. Once the data, options or CSS were changed, or a `mask`
 * hides something, the files no longer say what is shown: then the combined document, as
 * {@link workFiles} writes it.
 */
export function comparisonFiles(c: Comparison, doc: WorkDoc): ZipFile[] {
	if (!asOpened(c, doc)) return workFiles(doc);
	// Two files of one name from different folders: the second becomes `name (2).json`.
	const names = numberRepeats(
		c.files.map((f) => f.name),
		(name, n) => {
			const at = extensionStart(name);
			return `${name.slice(0, at)} (${n})${name.slice(at)}`;
		}
	);
	return c.files.map((f, i) => ({ ...f, name: names[i] }));
}
