// Masks a file an export carries beside its document, in the file's own format: the only way a file gets
// into an exported page or a zip (carried-files.ts), so none goes out with a value its masks hide.
import { uiLanguage } from '../i18n/language.svelte';
import { masked } from '../infer/as-shown';
import {
	cellReading,
	EACH,
	inLanguage,
	parsePattern,
	pathPattern,
	readAui,
	type AuiOptions
} from '../infer/aui';
import { textWithValue } from '../infer/data-copy';
import { stringify } from '../infer/json';
import { MarkdownDoc, parseMarkdown } from '../infer/markdown';
import { placeBlockOptions } from '../infer/markdown/markdown-options';
import { writtenMasked } from '../infer/masked-text';
import { keepingSpellings } from '../infer/values/written-digits';
import { parseResponse, type Parsed } from '../infer/wire';
import { readFile } from './decode';
import { baseName, fileStem } from './file-name';
import { folderOf, joinPath } from './folder-path';
import type { HiddenValues } from './hidden-values';
import { FOLDER_AUI, sidecarNames } from './sidecar';
import { mergedAui } from './sidecar-options';

/** Marks a file whose masks were applied: nothing else can be carried. */
declare const MASKED: unique symbol;

/** Describes a file an export carries, its masks applied. */
export interface CarriedFile {
	readonly bytes: Uint8Array;
	/** Marks a file whose bytes are text, which packs smaller. */
	readonly text: boolean;
	readonly [MASKED]: true;
}

/**
 * Says why a file isn't carried: a mask hides a value in it and its kind can't be written back masked
 * (`format`), it doesn't read (`unreadable`), or the aui file beside it doesn't, so its masks aren't known
 * (`settings`).
 */
export type LeftOutFor = 'format' | 'unreadable' | 'settings';

/** Holds the bytes a file's start is checked for a NUL in, which no text file holds. */
const SNIFFED_BYTES = 8 * 1024;

/** Tells whether bytes read as text: no NUL in their start. */
export const isText = (bytes: Uint8Array) =>
	!bytes.subarray(0, SNIFFED_BYTES).includes(0);

/** Makes a file to carry of bytes no mask hides anything in, or what is left of them. */
export const asCarried = (bytes: Uint8Array): CarriedFile =>
	({ bytes, text: isText(bytes) }) as CarriedFile;

/** Reads a file by its path; undefined where there is none. Throws where it can't be read. */
export type ReadBytes = (path: string) => Promise<Uint8Array | undefined>;

/**
 * Reads the options that apply to the file at `path` opened alone, its own aui file's over its folder's
 * `aui.json`, their words in `language`. `unknown` where one of them isn't JSON; `own` holds its own one's text.
 */
export async function optionsBeside(
	path: string,
	read: ReadBytes,
	language = uiLanguage()
): Promise<{ auiOptions: AuiOptions; unknown: boolean; own?: string }> {
	const at = (name: string) => joinPath(folderOf(path), name);
	const textOf = async (p: string) => {
		const bytes = await read(p);
		return bytes && new TextDecoder().decode(bytes);
	};
	const name = baseName(path);
	const [own, folder] = await Promise.all([
		textOf(at(sidecarNames(name).aui)),
		textOf(at(FOLDER_AUI))
	]);
	const { file } = mergedAui({
		dataNames: [name],
		...(folder !== undefined && {
			folders: [{ path: FOLDER_AUI, text: folder }]
		}),
		...(own !== undefined && { aui: own })
	});
	return {
		auiOptions: inLanguage(file, language),
		...(own !== undefined && { own }),
		unknown: [own, folder].some((text) => text && readAui(text).invalid)
	};
}

/** Keeps the masks of options; undefined where they set none. */
export function masksOf(auiOptions: AuiOptions): AuiOptions | undefined {
	const out: AuiOptions = {};
	for (const [pattern, { mask }] of Object.entries(auiOptions))
		if (mask) out[pattern] = { mask };
	return Object.keys(out).length ? out : undefined;
}

/**
 * Lists the masks a document's options set on the file at `path`, which it names: those on a field's name,
 * wherever the field is, and those on the place the document embeds the file at, moved to start at the file.
 * `dir` is the document's folder.
 */
export function masksFor(
	path: string,
	doc: { value: unknown; auiOptions: AuiOptions; dir: string }
): AuiOptions | undefined {
	const out: AuiOptions = {};
	const { value, dir } = doc;
	const auiOptions =
		value instanceof MarkdownDoc
			? placeBlockOptions(doc.auiOptions, value)
			: doc.auiOptions;
	for (const [pattern, { mask }] of Object.entries(auiOptions))
		if (mask && parsePattern(pattern) === undefined) out[pattern] = { mask };
	if (!(value instanceof MarkdownDoc)) return masksOf(out);
	value.blocks.forEach((b, i) => {
		const here =
			b.kind === 'embed'
				? joinPath(dir, b.path) === path
				: // One already read into its place (the command line's withEmbeds) keeps the file's name.
					b.kind === 'data' && b.name === fileStem(baseName(path));
		if (!here) return;
		const place = ['blocks', String(i), 'value'];
		for (const [pattern, { mask }] of Object.entries(auiOptions)) {
			const steps = parsePattern(pattern);
			if (!mask || !steps) continue;
			if (!place.every((s, n) => [s, '*', undefined].includes(steps[n])))
				continue;
			const inside = steps.slice(place.length).map((s) => {
				if (s === '*') return EACH;
				return /^\d+$/.test(s) ? Number(s) : s;
			});
			out[pathPattern(inside)] = { mask };
		}
	});
	return masksOf(out);
}

/** Applies each set of masks in turn. */
const under = (value: unknown, masks: readonly AuiOptions[]) =>
	masks.reduce((v, m) => masked(v, m), value);

/**
 * Applies `masks` to a file's bytes, in its own format, and adds what they hid to `hidden`; its bytes as
 * they are where they hide nothing in it. Says why where it can't. What is written is read again first, so
 * no file goes out that would read otherwise, or with a value left to mask.
 */
export async function maskedFile(
	path: string,
	bytes: Uint8Array,
	masks: readonly AuiOptions[],
	reading: AuiOptions,
	hidden: HiddenValues,
	locale?: string
): Promise<CarriedFile | LeftOutFor> {
	if (!masks.length) return asCarried(bytes);
	for (const m of masks) hidden.addFields(m);
	const file = new File([bytes as Uint8Array<ArrayBuffer>], baseName(path), {
		lastModified: 0
	});
	const read = await readFile(file, undefined, locale, { whole: true });
	if (read.error !== undefined) return 'unreadable';
	if (read.value) {
		const shown = under(read.value, masks);
		hidden.add(read.value, shown);
		return shown === read.value ? asCarried(bytes) : 'format';
	}
	const { text } = read.decoded;
	const parse = (t: string): Parsed =>
		keepingSpellings(() => parseResponse(t, path, cellReading(reading)));
	let parsed: Parsed;
	try {
		parsed = parse(text);
	} catch {
		return 'unreadable';
	}
	const { value } = parsed;
	const shown = under(value, masks);
	hidden.add(value, shown);
	// Of a key written twice, the value read is the last: the first could be one to hide.
	if (shown === value && !parsed.duplicates?.length) return asCarried(bytes);
	try {
		const written =
			value instanceof MarkdownDoc && shown instanceof MarkdownDoc
				? writtenMasked(text, value, shown)
				: textWithValue(text, parsed, shown);
		if (written === undefined) return 'format';
		const again =
			value instanceof MarkdownDoc
				? parseMarkdown(written)
				: parse(written).value;
		if (stringify(again) !== stringify(shown) || under(again, masks) !== again)
			return 'format';
		return asCarried(new TextEncoder().encode(written));
	} catch {
		return 'format';
	}
}
