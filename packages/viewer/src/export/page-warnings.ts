// Gives what an exported page says is wrong with the files it shows, and the keys it marks as written
// twice: all of fileWarnings, in the page's language. Only the words and the keys' places go into the page,
// never what a file holds, and a key only where the page's masked value still holds it.
import { translator } from '@arbitrary-ui/core/i18n/index';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import type { Token } from '@arbitrary-ui/core/infer/formats/token';
import { valueAt } from '@arbitrary-ui/core/infer/guards';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import {
	fileWarningList,
	unreadUnderMasks,
	type FileRead,
	type FileWarning
} from '@arbitrary-ui/core/input/file-warnings';
import { leftOutUnderMasks } from '@arbitrary-ui/core/input/schema-note';
import { tokenShown } from '@arbitrary-ui/core/input/token-note';
import type { CarriedFile } from '@arbitrary-ui/core/input/masked-file';
import { holdsMasked, placedOptions } from '@arbitrary-ui/core/infer/as-shown';
import {
	checkedAgainst,
	type SchemaChecked
} from '@arbitrary-ui/core/infer/schema/schema-file';
import { loadEmbed, type EmbedState } from '../render/markdown/markdown-embed';
import { embedKey, type PlainChecks } from './plain-markdown';
import type { PageOptions, PageSource } from './page';

/** Keeps what an exported page is told of its files. */
export interface PageWarnings {
	warnings?: FileWarning[];
	/** Says what the token shown is worth: worded as the page is read, since its expiry nears. */
	token?: Token;
	/** Lists the keys the page marks as written twice, by their paths in its value. */
	duplicates?: DuplicateKey[];
}

/** Holds what reading told of a file whose content the page holds, and where it is in the value. */
export interface EmbeddedRead {
	name: string;
	read: FileRead;
	/** Says where its content sits in the value; unset for a file compared, under one of its entries. */
	at?: Path;
	/** Holds the schema it goes by, which the page checks it against at its place. */
	schema?: { text: string; files: Record<string, string> };
	/** Holds what checking it as written came to; unset where its own masks hide a value of it. */
	checked?: SchemaChecked;
}

/**
 * Checks an embedded file as written against its schema. Undefined where it has none, or where a mask of its
 * own or of the document's (`auiOptions`, the file shown `at` a place) hides a value of it: that one may be
 * among those that break it.
 */
const embedChecked = (
	{
		value,
		beside: { schema, schemaFiles, masks }
	}: Extract<EmbedState, { kind: 'data' }>,
	auiOptions: AuiOptions,
	at: Path
): SchemaChecked | undefined =>
	schema?.trim()
	&& !holdsMasked(value, masks)
	&& !holdsMasked(value, auiOptions, at)
		? checkedAgainst(value, schema, schemaFiles)
		: undefined;

/** Tells whether `path` lies at or under `place`. */
const under = (path: Path, place: Path) =>
	place.every((step, i) => step === path[i]);

/**
 * Sorts the keys written twice that the page's `value` still holds into those it can mark, each at its
 * path in the page, and those it can't (the selected value itself is one). The value sits at `at` in the
 * document, or is a list of matches from `listed`; one masked whole or left out holds neither.
 */
function keptKeys(
	duplicates: readonly DuplicateKey[],
	value: unknown,
	at: Path,
	listed: readonly Path[] | undefined
): { marked: DuplicateKey[]; unmarked: DuplicateKey[] } {
	const marked: DuplicateKey[] = [];
	const unmarked: DuplicateKey[] = [];
	for (const d of duplicates) {
		const full = [...d.path, d.key];
		const i = listed?.findIndex((place) => under(full, place)) ?? -1;
		const place = listed ? listed[i] : at;
		if (!place || !under(full, place)) continue;
		const rest = full.slice(place.length);
		const found = valueAt(value, listed ? [i, ...rest] : rest);
		if (found === undefined) continue;
		// Marks go by the document's paths, or in a list by the list's.
		if (place.length > d.path.length) unmarked.push(d);
		else if (listed)
			marked.push({ ...d, path: [i, ...d.path.slice(place.length)] });
		else marked.push(d);
	}
	return { marked, unmarked };
}

/**
 * Keeps the keys written twice that one of `values`, each a whole file's as the page holds it, still holds.
 */
const heldKeys = (
	duplicates: readonly DuplicateKey[],
	values: readonly unknown[]
) =>
	duplicates.filter((d) =>
		values.some((v) => valueAt(v, [...d.path, d.key]) !== undefined)
	);

/**
 * Reads of the embeds a markdown page carries what reading told of each: of its file as it is, its keys
 * only where the file carried, masks applied, still holds them.
 */
async function embedReads(
	value: MarkdownDoc,
	files: ReadonlyMap<string, CarriedFile>,
	read: NonNullable<PageOptions['folder']>['read'],
	{
		auiOptions,
		locale,
		language
	}: { auiOptions: AuiOptions; locale?: string; language: string }
): Promise<EmbeddedRead[]> {
	const blob = (bytes: Uint8Array | undefined) =>
		bytes && new Blob([bytes as Uint8Array<ArrayBuffer>]);
	const found: EmbeddedRead[] = [];
	for (const [i, b] of value.blocks.entries()) {
		if (b.kind !== 'embed' || !files.has(b.path)) continue;
		const at: Path = ['blocks', i, 'value'];
		const o = { locale, language, whole: true };
		const original = await loadEmbed(
			async (path) => blob(await read(path)),
			b,
			at,
			o
		);
		if (original.kind !== 'data' && original.kind !== 'markdown') continue;
		let { duplicates } = original.read;
		if (duplicates) {
			const carried = await loadEmbed(
				(path) => Promise.resolve(blob(files.get(path)?.bytes)),
				b,
				at,
				o
			);
			duplicates = heldKeys(
				duplicates,
				carried.kind === 'data' ? [carried.value] : []
			);
		}
		// The page says at the embed what isn't applied of its schema.
		const told = { ...original.read, duplicates, schema: undefined };
		found.push({
			name: b.path,
			read: told,
			at,
			checked:
				original.kind === 'data'
					? embedChecked(original, auiOptions, at)
					: undefined
		});
	}
	return found;
}

/**
 * Gives what the page of `source` says is wrong: its own file's warnings, then those of each file whose
 * content it holds, under that file's name. `value` is what the page holds, masked, and `files` what it
 * carries beside it. `checks`: what breaks the schema of each embedded file no mask hides a value of.
 */
export async function pageWarnings(
	source: PageSource,
	value: unknown,
	files: ReadonlyMap<string, CarriedFile>,
	folder: PageOptions['folder']
): Promise<PageWarnings & { checks: PlainChecks }> {
	const { read, listed, embedded = [], language, catalogs, format } = source;
	const locale = format.locale ?? language;
	// Its blocks at their places, as where a warning is says them.
	const auiOptions = placedOptions(value, source.auiOptions, source.path);
	const words = {
		locale,
		translate: translator(language, catalogs),
		language,
		// The page's reader can set no option.
		advised: false
	};
	const { marked, unmarked } = keptKeys(
		read.duplicates ?? [],
		value,
		source.path ?? [],
		listed
	);
	const warnings: FileWarning[] = fileWarningList(
		source.dataName ?? source.fileName ?? '',
		{
			...read,
			duplicates: unmarked,
			unread: unreadUnderMasks(read.unread, auiOptions),
			token: undefined,
			schema: leftOutUnderMasks(read.schema, auiOptions)
		},
		words
	).map((w) => ({ ...w, file: undefined }));
	const carried =
		value instanceof MarkdownDoc && folder
			? await embedReads(value, files, folder.read, {
					auiOptions,
					locale,
					language
				})
			: [];
	for (const e of embedded) {
		const { duplicates } = e.read;
		warnings.push(
			...fileWarningList(
				e.name,
				{
					...e.read,
					unread: unreadUnderMasks(e.read.unread, auiOptions, e.at),
					schema: leftOutUnderMasks(e.read.schema, auiOptions, e.at),
					duplicates:
						duplicates
						&& heldKeys(
							duplicates,
							e.at ? [valueAt(value, e.at)] : Object.values(value ?? {})
						)
				},
				words
			)
		);
	}
	for (const e of carried)
		warnings.push(
			...fileWarningList(
				e.name,
				{
					...e.read,
					unread: unreadUnderMasks(e.read.unread, auiOptions, e.at)
				},
				words
			)
		);
	const checks = new Map(
		[...embedded, ...carried].flatMap(({ at, checked }) =>
			at && checked && !holdsMasked(valueAt(value, at), auiOptions, at)
				? [[embedKey(at), checked] as const]
				: []
		)
	);
	return {
		checks,
		...(warnings.length && { warnings }),
		...(read.token && {
			token: tokenShown(read.token, listed ? undefined : value, source.path)
		}),
		...(marked.length && { duplicates: marked })
	};
}
