// Masks a file an export carries beside its document, in the file's own format: the only way a file gets
// into an exported page or a zip (carried-files.ts), so none goes out with a value its masks hide.
import { uiLanguage } from '../i18n/language.svelte';
import { masked } from '../infer/as-shown';
import {
	cellReading,
	EACH,
	inLanguage,
	bareName,
	parsePattern,
	pathPattern,
	readAui,
	type AuiOptions,
	type FieldOptions
} from '../infer/aui';
import { textWithValue } from '../infer/data-copy';
import { jsonDuplicates } from '../infer/duplicates';
import { everyPiecePlaced } from '../infer/formats/csv-placed';
import { logRecords, repeatsLogfmtKey } from '../infer/formats/logs';
import { parseYaml } from '../infer/formats/yaml';
import { parseJson, stringify } from '../infer/json';
import { MarkdownDoc, parseMarkdown } from '../infer/markdown';
import { placeBlockOptions } from '../infer/markdown/markdown-options';
import { writtenMasked } from '../infer/masked-text';
import { maskedValues } from '../infer/masked-values';
import { unusedMasks } from '../infer/unused-masks';
import { keepingSpellings } from '../infer/values/written-digits';
import {
	parseResponse,
	readingOf,
	withTextsRead,
	type Parsed
} from '../infer/wire';
import { bomEncoding } from './bom';
import { readFile } from './decode';
import { textIn, type ReadBytes } from './text-in';
import { baseName, fileStem } from './file-name';
import { folderOf, folderPath, joinPath } from './folder-path';
import type { HiddenValues } from './hidden-values';
import { FOLDER_AUI, sidecarNames } from './sidecar';
import {
	auiFilesUsed,
	mergedAui,
	ownKeys,
	ownMasks,
	type UnusedMask
} from './sidecar-options';
import { setOwn } from '../infer/record';

/** Marks a file whose masks were applied: nothing else can be carried. */
declare const MASKED: unique symbol;

/** Describes a file an export carries, its masks applied. */
export interface CarriedFile {
	readonly bytes: Uint8Array;
	/** Marks a file whose bytes are text, which packs smaller. */
	readonly text: boolean;
	/** Marks a markdown file no one may read here (CarryingDocument.readable): no mask applies to it. */
	readonly unlooked?: true;
	readonly [MASKED]: true;
}

/**
 * Says why a file isn't carried: a mask hides a value in it and its kind can't be written back masked
 * (`format`), it doesn't read (`unreadable`), or the aui file beside it doesn't, so its masks aren't known
 * (`settings`).
 */
export type LeftOutFor = 'format' | 'unreadable' | 'settings';

/** Holds the bytes a file's start is checked for a NUL in, which no text holds but one in UTF-16. */
const SNIFFED_BYTES = 8 * 1024;

/** Tells whether bytes read as text: a byte-order mark first, or no NUL in their start. */
export const isText = (bytes: Uint8Array) =>
	bomEncoding(bytes) !== undefined
	|| !bytes.subarray(0, SNIFFED_BYTES).includes(0);

/** Makes a file to carry of bytes no mask hides anything in, or what is left of them. */
export const asCarried = (bytes: Uint8Array): CarriedFile =>
	({ bytes, text: isText(bytes) }) as CarriedFile;

/**
 * Reads the options that apply to the file at `path` opened alone, its own aui file's over its folder's
 * `aui.json`, their words in `language`. `unknown` where one of them isn't JSON; `own` and `folder` hold their
 * texts, `fromFolder` whether any that applies is the folder's, and `ownMasks` the keys its own one masks.
 */
export async function optionsBeside(
	path: string,
	read: ReadBytes,
	language = uiLanguage()
): Promise<{
	auiOptions: AuiOptions;
	unknown: boolean;
	own?: string;
	folder?: string;
	fromFolder: boolean;
	ownMasks: string[];
}> {
	const at = (name: string) => joinPath(folderOf(path), name);
	const textOf = async (p: string) => {
		const bytes = await read(p);
		return bytes && textIn(bytes);
	};
	const name = baseName(path);
	const [own, folder] = await Promise.all([
		textOf(at(sidecarNames(name).aui)),
		textOf(at(FOLDER_AUI))
	]);
	const { file, sources } = mergedAui({
		dataNames: [name],
		...(folder !== undefined && {
			folders: [{ path: FOLDER_AUI, text: folder }]
		}),
		...(own !== undefined && { aui: own })
	});
	return {
		auiOptions: inLanguage(file, language),
		...(own !== undefined && { own }),
		...(folder !== undefined && { folder }),
		fromFolder: auiFilesUsed(sources).some((f) => f.kind === 'folder'),
		ownMasks: ownMasks(ownKeys(sources)),
		unknown: [own, folder].some((text) => text && readAui(text).invalid)
	};
}

/** Lists the masks the own aui file of the file at `path` sets (optionsBeside) that hide nothing in it, `value`. */
export const unusedMasksOf = (
	path: string,
	value: unknown,
	beside: { auiOptions: AuiOptions; ownMasks: readonly string[] }
): UnusedMask[] =>
	beside.ownMasks.length
		? unusedMasks(beside.ownMasks, value, beside.auiOptions).map((m) => ({
				...m,
				file: sidecarNames(baseName(path)).aui,
				of: baseName(path)
			}))
		: [];

/** Holds a data file as read from its bytes: `text` and `parsed` unset for one a plugin reads whole. */
export interface DataRead {
	value: unknown;
	text?: string;
	parsed?: Parsed;
}

/** Gives what reads the text of the data file `name` as `options` say, how its numbers are spelled remembered. */
const reader =
	(name: string, options: AuiOptions) =>
	(text: string): Parsed =>
		keepingSpellings(() => parseResponse(text, name, cellReading(options)));

/** Reads a data file's bytes under the options that say how its cells read; undefined where it doesn't read. */
export async function readData(
	path: string,
	bytes: Uint8Array,
	reading: AuiOptions,
	locale?: string,
	o?: { whole?: boolean }
): Promise<DataRead | undefined> {
	const file = new File([bytes as Uint8Array<ArrayBuffer>], baseName(path), {
		lastModified: 0
	});
	const parse = reader(path, reading);
	const read = await readFile(file, undefined, locale, o);
	if (read.error !== undefined) return undefined;
	if (read.value) return { value: read.value };
	const { text } = read.decoded;
	try {
		const parsed = parse(text);
		return { value: parsed.value, text, parsed };
	} catch {
		return undefined;
	}
}

/** Keeps the masks of options; undefined where they set none. */
export function masksOf(auiOptions: AuiOptions): AuiOptions | undefined {
	const out: AuiOptions = {};
	for (const [pattern, { mask }] of Object.entries(auiOptions))
		if (mask) setOwn(out, pattern, { mask });
	return Object.keys(out).length ? out : undefined;
}

/**
 * Lists the masks a document's options set on the file at `path`, which it names: those on a field's name,
 * wherever the field is, and those on the place the document embeds the file at, moved to start at the file.
 * `dir` is the document's folder.
 */
export function masksFor(path: string, doc: Naming): AuiOptions | undefined {
	const { byName, inPlace } = reaching(path, doc, ({ mask }) =>
		mask ? { mask } : undefined
	);
	return masksOf({ ...byName, ...inPlace });
}

/**
 * Lists the options a document sets on the file at `path` that say what of it leads to a file, `link` and `format`, as
 * masksFor does, where it embeds the file: opened by itself, a file shows by its own alone.
 */
export function linksFor(path: string, doc: Naming): AuiOptions | undefined {
	const { byName, inPlace } = reaching(path, doc, ({ link, format }) =>
		link || format
			? { ...(link && { link }), ...(format && { format }) }
			: undefined
	);
	return inPlace && { ...byName, ...inPlace };
}

/** Holds a document that names a file: its value, its options and its folder. */
interface Naming {
	value: unknown;
	auiOptions: AuiOptions;
	dir: string;
}

/**
 * Finds what `take` picks of a document's options that reaches the file at `path`: by a field's name, and by the place
 * the document embeds it at, moved to start at the file; `inPlace` is undefined where it doesn't embed it.
 */
function reaching(
	path: string,
	doc: Naming,
	take: (options: FieldOptions) => FieldOptions | undefined
): { byName: AuiOptions; inPlace?: AuiOptions } {
	const byName: AuiOptions = {};
	let inPlace: AuiOptions | undefined;
	const { value, dir } = doc;
	const auiOptions =
		value instanceof MarkdownDoc
			? placeBlockOptions(doc.auiOptions, value)
			: doc.auiOptions;
	for (const [pattern, options] of Object.entries(auiOptions)) {
		// The file is data all through: the name reaches it as in one opened alone.
		const bare = bareName(pattern);
		const own = take(options);
		if (own && bare) setOwn(byName, bare.name, own);
	}
	if (!(value instanceof MarkdownDoc)) return { byName };
	value.blocks.forEach((b, i) => {
		const here =
			b.kind === 'embed'
				? folderPath(dir, b.path) === path
				: // One already read into its place (the command line's withEmbeds) keeps the file's name.
					b.kind === 'data' && b.name === fileStem(baseName(path));
		if (!here) return;
		inPlace ??= {};
		const place = ['blocks', String(i), 'value'];
		for (const [pattern, options] of Object.entries(auiOptions)) {
			const steps = parsePattern(pattern);
			const own = take(options);
			if (!own || !steps) continue;
			if (!place.every((s, n) => [s, '*', undefined].includes(steps[n])))
				continue;
			const inside = steps.slice(place.length).map((s) => {
				if (s === '*') return EACH;
				return /^\d+$/.test(s) ? Number(s) : s;
			});
			setOwn(inPlace, pathPattern(inside), own);
		}
	});
	return { byName, inPlace };
}

/** Applies each set of masks in turn. */
const under = (value: unknown, masks: readonly AuiOptions[]) =>
	masks.reduce((v, m) => masked(v, m), value);

/**
 * Applies `masks` to a file's bytes, in its own format, and adds what they hid to `hidden`; its bytes as
 * they are where they hide nothing in it. Says why where it can't. What is written is read again first, so
 * no file goes out that would read otherwise, or with a value left to mask. `onread` gets what it holds, unmasked.
 */
export async function maskedFile(
	path: string,
	bytes: Uint8Array,
	masks: readonly AuiOptions[],
	reading: AuiOptions,
	hidden: HiddenValues,
	locale?: string,
	onread?: (value: unknown) => void
): Promise<CarriedFile | LeftOutFor> {
	if (!masks.length) return asCarried(bytes);
	for (const m of masks) hidden.addFields(m);
	const read = await readData(path, bytes, reading, locale, { whole: true });
	if (!read) return 'unreadable';
	const { value, text, parsed } = read;
	onread?.(value);
	const shown = under(value, masks);
	hidden.add(value, shown);
	if (text === undefined || !parsed)
		return shown === value ? asCarried(bytes) : 'format';
	try {
		if (shown === value && allPlaced(text, parsed, reading))
			return asCarried(bytes);
		let written: string | undefined;
		if (value instanceof MarkdownDoc && shown instanceof MarkdownDoc) {
			written = writtenMasked(text, value, shown);
			if (!readsAs(shown, parseMarkdown(written), masks)) return 'format';
		} else written = writtenBack(path, text, parsed, shown, masks, reading);
		return written === undefined
			? 'format'
			: asCarried(new TextEncoder().encode(written));
	} catch {
		return 'format';
	}
}

/** Matches a YAML merge that writes its map in place: a key of it written over is in no value. */
const MERGED_IN_PLACE = /<<["']?\s*:(?!\s*\*)/;

/**
 * Tells whether the value a text reads as holds every piece of it but comments, titles and the like, which go as
 * written: only then do the masks, which look at the value, cover the text. A key written twice is read by its last
 * value alone, and a CSV's reader may leave out a row (everyPiecePlaced).
 */
function allPlaced(text: string, parsed: Parsed, reading: AuiOptions): boolean {
	if (parsed.csv !== undefined)
		return everyPiecePlaced(
			text,
			parsed.value,
			readingOf(parsed, cellReading(reading)).header
		);
	if (parsed.token) return true;
	if (parsed.duplicates?.length) return false;
	if (parsed.log === 'json')
		return !logRecords(text.replace(/^\uFEFF/, ''), parsed.unwrapped).some(
			repeatsKey
		);
	if (parsed.log === 'logfmt') return !logRecords(text).some(repeatsLogfmtKey);
	return !parsed.unwrapped && !(parsed.yaml && MERGED_IN_PLACE.test(text));
}

/** Tells whether a line of JSON writes a key twice; a line that doesn't read shows whole. */
function repeatsKey(line: string): boolean {
	try {
		return jsonDuplicates(line, parseJson(line)).length > 0;
	} catch {
		return false;
	}
}

/** Tells whether `again`, what a masked text reads as, is `shown`, with nothing left in it that `masks` would hide. */
const readsAs = (
	shown: unknown,
	again: unknown,
	masks: readonly AuiOptions[]
): boolean =>
	stringify(again) === stringify(shown) && under(again, masks) === again;

/**
 * Writes `shown`, what `masks` leave of the text that read as `parsed`, in its own format: over the values' own
 * places where each has one, else anew (textWithValue). Reads it again as `reading` says, to prove it. Undefined where the format can't be written, the text would read otherwise, or
 * a CSV has a piece the value lacks.
 * Throws where that doesn't read.
 */
function writtenBack(
	name: string,
	text: string,
	parsed: Parsed,
	shown: unknown,
	masks: readonly AuiOptions[],
	reading: AuiOptions,
	asWritten = false
): string | undefined {
	const read = reader(name, reading);
	const placed = allPlaced(text, parsed, reading);
	const format = placed && inPlace(parsed);
	if (format)
		try {
			const over = maskedValues(text, parsed.value, shown, format);
			// Its comments, which are part of no value, take a second parse of a YAML text: not read here.
			const again = (t: string) =>
				format === 'yaml'
					? withTextsRead(
							{ value: parseYaml(t), yaml: true },
							cellReading(reading)
						)
					: read(t);
			if (over !== undefined && readsAs(shown, again(over).value, masks))
				return over;
		} catch {
			// A mask over an anchor that others use, a place no text can stand in: written anew.
		}
	const written = keepingSpellings(() =>
		textWithValue(text, parsed, shown, {
			asWritten,
			placed,
			reading: readingOf(parsed, cellReading(reading))
		})
	);
	return written !== undefined && readsAs(shown, read(written).value, masks)
		? written
		: undefined;
}

/** Says which format a text is in whose values are masked over their places (maskedValues); undefined for any other. */
const inPlace = (p: Parsed): 'json' | 'yaml' | undefined => {
	if (p.yaml) return 'yaml';
	const other =
		p.csv !== undefined || p.log || p.markdown || p.toml || p.xml || p.token;
	return other || p.unwrapped ? undefined : 'json';
};

/**
 * Masks the text of the data file `name`, shown as `value` under `auiOptions`, in its own format, with the value it
 * then reads as: the text itself where they hide nothing in it. Undefined where only the value can go: the text is
 * another than it was read from, its format can't be written back, a CSV has quotes or rows out of place or a
 * piece the value lacks, or the text would read otherwise.
 */
export function maskedText(
	name: string,
	text: string,
	value: unknown,
	auiOptions: AuiOptions
): { text: string; read: unknown; shown: unknown } | undefined {
	try {
		const parsed = reader(name, auiOptions)(text);
		const read = parsed.value;
		if (stringify(read) !== stringify(value)) return undefined;
		const shown = masked(read, auiOptions);
		const masks = [auiOptions];
		if (shown === read && allPlaced(text, parsed, auiOptions))
			return { text, read, shown };
		if (parsed.token || typeof read !== 'object') return undefined;
		const written = writtenBack(
			name,
			text,
			parsed,
			shown,
			masks,
			auiOptions,
			true
		);
		return written === undefined ? undefined : { text: written, read, shown };
	} catch {
		return undefined;
	}
}
