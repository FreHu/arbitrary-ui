// Says where a file isn't checked against the schema it goes by: the one it names is on the web, or can't be
// read, or a part of the one in use is. Without it, data nobody checked shows as clean data.
import { t } from '../i18n/language.svelte';
import type { Translate } from '../i18n/index';
import { masked } from '../infer/as-shown';
import type { AuiOptions, Path } from '../infer/aui';
import { namedLeftOut } from '../infer/left-out';
import { refsLeftOut, webAddress } from '../infer/schema/schema-refs';
import { namedSchema, type NamedSchema } from './named-schema';
import { sidecarNames } from './sidecar';

/** Describes what isn't applied of the schema a file goes by. */
export interface SchemaLeftOut {
	/** Holds the schema the file names, where it isn't the one in use. */
	named?: NamedSchema;
	/** Names the schema beside the data, in use in its place. */
	instead?: string;
	/** Lists the files the schema in use refers to that weren't read: paths from its folder, and addresses. */
	refs?: string[];
	/** Names the file the schema would be found as, saved beside the data. */
	saveAs?: string;
}

/** Holds a file's schema as a host read it. */
export interface SchemaRead {
	schema?: string;
	/** Says where it was read: its path from the data's folder, or its address. Unset: `name.schema.json`. */
	schemaPath?: string;
	schemaFiles?: Record<string, string>;
}

/**
 * Tells what isn't applied of the schema that the file `name`, holding `text`, goes by; undefined where all of
 * it is, and for a file without one. `alone`: the host reads nothing beside the file, so a schema saved
 * there wouldn't be found.
 */
export function schemaLeftOut(
	{ name, text }: { name?: string; text: string },
	{ schema, schemaPath, schemaFiles = {} }: SchemaRead,
	{ alone = false }: { alone?: boolean } = {}
): SchemaLeftOut | undefined {
	const beside = name && sidecarNames(name).schema;
	const used = schema?.trim() ? (schemaPath ?? beside ?? '') : undefined;
	const named = namedSchema(text, name);
	const applied =
		!named || (used !== undefined && used === (named.path ?? named.url));
	const refs = used === undefined ? [] : refsLeftOut(schema!, schemaFiles);
	if (applied && !refs.length) return undefined;
	return {
		...(!applied && { named }),
		...(!applied && used && { instead: used }),
		...(refs.length && { refs }),
		...(!applied && !used && !alone && beside && { saveAs: beside })
	};
}

/**
 * Hides the schema's address where `auiOptions` mask the field that holds it, for what an export says; the
 * file's content sits at `path`. Undefined where they mask the file whole: its schema tells what it holds.
 */
export function leftOutUnderMasks(
	left: SchemaLeftOut | undefined,
	auiOptions: AuiOptions | undefined,
	path: Path = []
): SchemaLeftOut | undefined {
	if (!left?.named) return left;
	const { written } = left.named;
	const shown = masked({ $schema: written }, auiOptions, path);
	if (typeof shown !== 'object') return undefined;
	const now = (shown as { $schema: unknown }).$schema;
	return now === written ? left : { ...left, named: { written: String(now) } };
}

/** Holds a piece of a note: its text, and where it links. */
export interface NotePart {
	text: string;
	href?: string;
}

/** Marks an address inside a translated sentence, so the page can make it a link. */
const MARK = String.fromCharCode(0xe000);

/** Splits a sentence at the addresses marked in it. */
const partsOf = (sentence: string): NotePart[] =>
	sentence
		.split(MARK)
		.map((text, i) => (i % 2 ? { text, href: webAddress(text) } : { text }))
		.filter((p) => p.text !== '');

/** Names at most this many files a schema refers to; the rest are counted. */
const NAMED_REFS = 3;

const marked = (s: string) => (webAddress(s) ? `${MARK}${s}${MARK}` : s);

/** Says what `left` leaves out, in pieces, its addresses apart. */
export function schemaNoteParts(
	{ named, instead, refs = [], saveAs }: SchemaLeftOut,
	{ translate = t }: { translate?: Translate } = {}
): NotePart[] {
	const said: string[] = [];
	if (named) {
		const schema = marked(named.url ?? named.written);
		if (instead)
			said.push(translate('schemaNote.instead', { file: instead, schema }));
		else if (named.url) said.push(translate('schemaNote.web', { schema }));
		else said.push(translate('schemaNote.unread', { schema }));
		if (saveAs && named.url)
			said.push(translate('schemaNote.saveBeside', { file: saveAs }));
	}
	if (refs.length)
		said.push(
			translate('schemaNote.partly', {
				files: namedLeftOut(refs.map(marked), NAMED_REFS)
			})
		);
	return partsOf(said.join(' '));
}

/** Says what `left` leaves out as one text. */
export const schemaNote = (
	left: SchemaLeftOut,
	words?: { translate?: Translate }
): string =>
	schemaNoteParts(left, words)
		.map((p) => p.text)
		.join('');
