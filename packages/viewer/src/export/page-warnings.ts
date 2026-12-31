// Gives what an exported page says is wrong with the files it shows, and the keys it marks as written
// twice: all of fileWarnings, in the page's language. Only the words and the keys' places go into the page,
// never what a file holds, and a key only where the page's masked value still holds it.
import { translator } from '@arbitrary-ui/core/i18n/index';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import type { Token } from '@arbitrary-ui/core/infer/formats/token';
import { valueAt } from '@arbitrary-ui/core/infer/guards';
import {
	fileWarningList,
	unreadUnderMasks,
	type FileRead,
	type FileWarning
} from '@arbitrary-ui/core/input/file-warnings';
import { leftOutUnderMasks } from '@arbitrary-ui/core/input/schema-note';
import { tokenShown } from '@arbitrary-ui/core/input/token-note';
import { holdsMasked, placedOptions } from '@arbitrary-ui/core/infer/as-shown';
import type { SchemaChecked } from '@arbitrary-ui/core/infer/schema/schema-file';
import { embedKey, type PlainChecks } from './plain-markdown';
import type { PageSource } from './page';
import { heldKeys } from './page-embeds';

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
 * Gives what the page of `source` says is wrong: its own file's warnings, then those of each file whose
 * content it holds, under that file's name. `value` is what the page holds, masked, and `carried` what
 * reading told of the embeds it carries as files (carriedReads). `checks`: what breaks the schema of each embedded file no mask hides a value of.
 */
export function pageWarnings(
	source: PageSource,
	value: unknown,
	carried: readonly EmbeddedRead[]
): PageWarnings & { checks: PlainChecks } {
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
