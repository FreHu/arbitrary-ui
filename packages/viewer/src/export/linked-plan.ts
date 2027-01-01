// Runs the walk an export runs (core's carriedFiles) for its dialog, and says what there is to know of each file: where a
// field of it is hidden or masked. LinkedChoice keeps what the reader ticks.
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { masked } from '@arbitrary-ui/core/infer/as-shown';
import { isDataName } from '@arbitrary-ui/core/infer/file-names';
import { isLog } from '@arbitrary-ui/core/infer/locate';
import { namedLeftOut } from '@arbitrary-ui/core/infer/left-out';
import {
	carriedFiles,
	type Carried
} from '@arbitrary-ui/core/input/carried-files';
import {
	encodedPath,
	FolderFiles
} from '@arbitrary-ui/core/input/document-files';
import { baseName, extensionOf } from '@arbitrary-ui/core/input/file-name';
import {
	folderOf,
	joinPath,
	namesAmong
} from '@arbitrary-ui/core/input/folder-path';
import { placesOfLinks } from '@arbitrary-ui/core/input/follow-link';
import { HiddenValues } from '@arbitrary-ui/core/input/hidden-values';
import {
	masksFor,
	optionsBeside,
	readData
} from '@arbitrary-ui/core/input/masked-file';
import { optionFiles } from '@arbitrary-ui/core/input/option-files';
import {
	companionName,
	FOLDER_AUI,
	isAuiFile,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import type { LinkedFile } from '../render/diagram/linked-files.svelte.ts';
import { coveredFields, type CoveredFields } from './covered-fields';
import type { ComparedFiles, DocumentToExport } from './export-page';
import type { PageOptions } from './page';

/** Holds the folder an export takes its files from. */
export type Folder = NonNullable<PageOptions['folder']>;

/** Holds the part of the document that goes out, masked, and the options that show it. */
export interface PartOut {
	value: unknown;
	path?: Path;
	auiOptions: AuiOptions;
	schemaOptions?: AuiOptions;
	/** Says it is what the select option found, the rest left behind. */
	selected?: boolean;
}

/** Holds the files of one way the ticks stand. */
export interface Planned extends Carried {
	referred: Map<string, ReadonlySet<string>>;
}

/** Runs the export's own walk, the linked files that go being `linked`; a file that can't be read is noted, and empty. */
export async function walkOf(
	{ settings, work }: DocumentToExport,
	{ files, read, readable }: Folder,
	part: PartOut,
	/** Says it is a page, which takes what its CSS names. */
	page: boolean,
	linked: ReadonlySet<string> | undefined
): Promise<{ plan: Planned; failed: Map<string, unknown> }> {
	const listed = new Set(files);
	const failed = new Map<string, unknown>();
	const hidden = new HiddenValues();
	hidden.add(work.value, masked(work.value, work.auiOptions));
	hidden.addFields(work.auiOptions);
	const referred: Planned['referred'] = new Map();
	const { value, path: at, auiOptions, schemaOptions } = part;
	const beside = files.filter((path) => path !== work.name);
	const carried = await carriedFiles(
		page ? [settings.css ?? '', settings.hostCss ?? ''] : [],
		beside,
		async (path) => {
			let bytes: Uint8Array | undefined;
			try {
				bytes = await read(path);
				if (!bytes && listed.has(path)) failed.set(path, undefined);
			} catch (e) {
				failed.set(path, e);
			}
			return bytes ?? (failed.has(path) ? new Uint8Array() : undefined);
		},
		{
			value,
			auiOptions,
			schemaOptions,
			path: at,
			hidden,
			named: optionFiles(auiOptions, '', new FolderFiles(beside)),
			locale: settings.format?.locale,
			linked,
			readable,
			referred
		}
	);
	return { plan: { ...carried, referred }, failed };
}

/** Says a thing about a file, under its name; `warn` where whoever sends it should look twice. */
export interface Said {
	text: string;
	warn: boolean;
}

/** Gives `folder` with each file read once: what the dialog read is what goes out. */
export function readOnce(folder: Folder): Folder {
	const read = new Map<string, ReturnType<Folder['read']>>();
	return {
		...folder,
		read(path) {
			let known = read.get(path);
			if (!known) read.set(path, (known = folder.read(path)));
			return known;
		}
	};
}

/** Tells a file that says how another shows, which goes with that one and has no line of its own. */
export const isSide = (path: string) =>
	isAuiFile(baseName(path)) || /\.css$|\.schema\.json$/i.test(path);

/** Caps a data file read for the fields hidden in it. */
const LOOKED_INTO = 8 * 1024 * 1024;

/** Names at most this many fields of a file. */
const NAMED_FIELDS = 5;

/** Words the fields of a file that are hidden, and those masked. */
export function coveredSaid({
	hidden,
	masked,
	whole,
	tiles
}: CoveredFields): Said[] {
	if (whole) return [{ text: t('exportFiles.whole'), warn: false }];
	const said = (
		key: 'exportFiles.hidden' | 'exportFiles.masked',
		of: string[]
	) => t(key, { fields: namedLeftOut(of, NAMED_FIELDS), count: of.length });
	return [
		...(tiles ? [{ text: t('exportFiles.tiles'), warn: true }] : []),
		...(hidden.length
			? [{ text: said('exportFiles.hidden', hidden), warn: true }]
			: []),
		...(masked.length
			? [{ text: said('exportFiles.masked', masked), warn: false }]
			: [])
	];
}

/** Gives how large the file is that the document was read from, where its bytes are at hand. */
export const sizeOfOriginal = (original: DocumentToExport['original']) =>
	original instanceof Blob ? original.size : original?.length;

/** Gives how large the files compared are together. */
export const comparedSize = ({ files }: ComparedFiles): number =>
	files.reduce((n, f) => {
		if ('text' in f) return n + byteLength(f.text);
		return n + (f.bytes.length || (f.file?.size ?? 0));
	}, 0);

const byteLength = (text: string) => new TextEncoder().encode(text).length;

/** Gives how large the document is, as its file holds it, or the files it compares. */
export function sizeOfDocument({
	work,
	original,
	comparison
}: DocumentToExport): number {
	if (comparison) return comparedSize(comparison);
	return sizeOfOriginal(original) ?? byteLength(work.text);
}

/** Finds the fields hidden and masked in what goes out of the document. */
export const ownCovered = (d: DocumentToExport, part: PartOut) =>
	coveredFields(part.value, {
		...part,
		format: d.settings.format,
		log: isLog(d.format)
	});

const NONE: CoveredFields = { hidden: [], masked: [] };

/** Finds the fields hidden and masked in the data file at `path`, by its own options and the document's masks on it. */
export async function fieldsOf(
	path: string,
	read: Folder['read'],
	d: DocumentToExport
): Promise<CoveredFields> {
	if (!isDataName(path)) return NONE;
	const { auiOptions } = await optionsBeside(path, read);
	const { value, auiOptions: around } = d.work;
	const options = {
		...auiOptions,
		...Object.fromEntries(
			Object.entries(
				masksFor(path, { value, auiOptions: around, dir: '' }) ?? {}
			).map(([key, { mask }]) => [key, { ...auiOptions[key], mask }])
		)
	};
	const bytes = await read(path);
	if (!bytes || bytes.length > LOOKED_INTO) return NONE;
	const data = await readData(path, bytes, auiOptions);
	return data
		? coveredFields(data.value, {
				auiOptions: options,
				format: d.settings.format,
				log: !!data.parsed?.log
			})
		: NONE;
}

/** Makes the line of the file at `path`, from the document's folder. */
export function lineOf(path: string, shown: boolean): LinkedFile {
	const name = baseName(path) || path;
	return {
		key: path,
		href: encodedPath(path),
		name,
		folder: path.slice(0, path.length - name.length),
		found: 'file',
		shown,
		times: 1,
		masked: false
	};
}

/** Lists where the files that go with the one at `path` would lie. */
export function besideOf(path: string): string[] {
	const { aui, css, schema } = sidecarNames(path);
	const beside = [FOLDER_AUI, companionName(baseName(path))];
	return [
		aui,
		css,
		schema,
		...beside.flatMap((name) =>
			name === undefined ? [] : [joinPath(folderOf(path), name)]
		)
	];
}

/** Makes what says where links lead in the folder, for links from its root. */
export function placesAmong({ files, read }: Folder) {
	const listed = new Set(files);
	const names = (dir: string) => Promise.resolve(namesAmong(files, dir));
	return (hrefs: readonly string[]) =>
		placesOfLinks('', hrefs, names, async (path) => {
			if (listed.has(path)) return 'file';
			if (await names(path)) return 'folder';
			// The list leaves out a name without an extension, as it may be a folder's.
			const there =
				!extensionOf(path) && (await read(path).catch(() => undefined));
			return there ? 'file' : undefined;
		});
}
