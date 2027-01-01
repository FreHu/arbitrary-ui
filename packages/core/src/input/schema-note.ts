// Says where a file isn't checked against the schema it goes by: the one it names is on the web, or can't be
// read, or a part of the one in use is. Without it, data nobody checked shows as clean data.
import { t } from '../i18n/language.svelte';
import type { Translate } from '../i18n/index';
import { masked } from '../infer/as-shown';
import type { AuiOptions, Path } from '../infer/aui';
import { formatDate } from '../infer/values/dates';
import { namedLeftOut } from '../infer/left-out';
import { refsLeftOut, webAddress } from '../infer/schema/schema-refs';
import {
	schemasNamed,
	type NamedSchema,
	type NamesSchema
} from './named-schema';
import { sidecarNames } from './sidecar';
import { own } from '../infer/record';

/** Says why a schema, or a part of one, didn't load from the web. */
export type SchemaFailure =
	| { reason: 'moved'; to: string }
	| { reason: 'status'; status: number }
	| {
			reason:
				| 'address'
				| 'redirects'
				| 'size'
				| 'total'
				| 'time'
				| 'network'
				| 'json';
	  };

/** Says what a host that loads schemas from the web made of one's address. */
export type SchemaLoad =
	/** On its way: nothing is said meanwhile. */
	| { why: 'loading' }
	/** Its site isn't allowed: the reader may load it. */
	| { why: 'ask' }
	/** Nothing loads: downloads are off in the editor's settings, or the workspace isn't trusted. */
	| { why: 'off' }
	| { why: 'untrusted' }
	| { why: 'failed'; failure: SchemaFailure }
	/** Applied from a copy made at `since` (ms), as its site can't be asked for a newer one. */
	| { why: 'old'; since: number; failure: SchemaFailure };

/** Describes what isn't applied of the schema a file goes by. */
export interface SchemaLeftOut {
	/** Holds the schema named for the file, where it isn't the one in use. */
	named?: NamedSchema;
	/** Names the schema in use in its place. */
	instead?: string;
	/** Lists the files the schema in use refers to that weren't read: paths from its folder, and addresses. */
	refs?: string[];
	/** Names the file the schema would be found as, saved beside the data. */
	saveAs?: string;
	/** Holds what became of the first of those on the web, where the host loads them. */
	load?: { url: string; state: SchemaLoad };
}

/** Holds a file's schema as a host read it. */
export interface SchemaRead {
	schema?: string;
	/** Says where it was read: its path from the data's folder, or its address. Unset: `name.schema.json`. */
	schemaPath?: string;
	schemaFiles?: Record<string, string>;
}

/**
 * Tells what isn't applied of the schema that the file `of.name` goes by (schemasNamed); undefined where all
 * of it is, and for a file without one. `alone`: the host reads nothing beside the file, so a schema saved
 * there wouldn't be found. `loads`: what a host that loads schemas made of each address.
 */
export function schemaLeftOut(
	of: NamesSchema,
	{ schema, schemaPath, schemaFiles = {} }: SchemaRead,
	{
		alone = false,
		loads = {}
	}: { alone?: boolean; loads?: Record<string, SchemaLoad> } = {}
): SchemaLeftOut | undefined {
	const beside = of.name && sidecarNames(of.name).schema;
	const used = schema?.trim() ? (schemaPath ?? beside ?? '') : undefined;
	const { first, last } = schemasNamed(of);
	// A folder's counts only where no other is named or there: one beside the data goes before it.
	const named = first[0] ?? (used && used === beside ? undefined : last);
	const loading = (url: string | undefined) =>
		url !== undefined && own(loads, url)?.why === 'loading';
	const applied =
		!named
		|| (used !== undefined && used === (named.path ?? named.url))
		|| loading(named.url);
	const refs =
		used === undefined
			? []
			: refsLeftOut(schema!, schemaFiles).filter((r) => !loading(r));
	const stateOf = (url: string | undefined) =>
		url !== undefined && loads[url] ? { url, state: loads[url] } : undefined;
	if (applied && !refs.length) {
		const old = [used ?? '', ...Object.keys(schemaFiles)].find(
			(url) => own(loads, url)?.why === 'old'
		);
		return old === undefined ? undefined : { load: stateOf(old) };
	}
	const states = refs.flatMap((r) => stateOf(r) ?? []);
	const load =
		(applied ? undefined : stateOf(named.url))
		?? states.find((s) => s.state.why === 'ask')
		?? states[0];
	return {
		...(!applied && { named }),
		...(!applied && used && { instead: used }),
		...(refs.length && { refs }),
		...(!applied
			&& !used
			&& !alone
			&& load?.state.why !== 'ask'
			&& beside && { saveAs: beside }),
		...(load && { load })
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
	// Named in an aui file, no field of the data holds the address.
	if (left.named.by) return left;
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

/** Says why a schema on the web isn't loaded; undefined where the reader only has to ask for it. */
function whyNot(
	{ url, state }: NonNullable<SchemaLeftOut['load']>,
	translate: Translate
): string | undefined {
	if (state.why === 'off') return translate('schemaNote.turnedOff');
	if (state.why === 'untrusted') return translate('schemaNote.untrusted');
	if (!('failure' in state)) return undefined;
	const { failure } = state;
	return translate('schemaNote.failed', {
		reason: failure.reason,
		site: new URL(failure.reason === 'moved' ? failure.to : url).host,
		status: failure.reason === 'status' ? String(failure.status) : ''
	});
}

/**
 * Names the button the note has, where the host loads schemas: the address it loads, and whether that was
 * tried before. None where nothing can load it.
 */
export function schemaAction({
	load
}: SchemaLeftOut): { url: string; again: boolean } | undefined {
	if (!load) return undefined;
	const { url, state } = load;
	if (state.why === 'ask') return { url, again: false };
	if (!('failure' in state)) return undefined;
	const { reason } = state.failure;
	if (reason === 'moved') return { url, again: false };
	return reason === 'address' || reason === 'total'
		? undefined
		: { url, again: true };
}

/** Says what `left` leaves out, in pieces, its addresses apart. */
export function schemaNoteParts(
	{ named, instead, refs = [], saveAs, load }: SchemaLeftOut,
	{ translate = t, locale }: { translate?: Translate; locale?: string } = {}
): NotePart[] {
	const said: string[] = [];
	const why = load && whyNot(load, translate);
	if (load?.state.why === 'old')
		said.push(
			translate('schemaNote.old', {
				date: formatDate(new Date(load.state.since), false, { locale })
			})
		);
	if (named) {
		const schema = marked(named.url ?? named.written);
		if (instead)
			said.push(translate('schemaNote.instead', { file: instead, schema }));
		else if (named.url)
			said.push(
				translate(load ? 'schemaNote.at' : 'schemaNote.web', { schema })
			);
		else said.push(translate('schemaNote.unread', { schema }));
		if (load?.url === named.url && why) said.push(why);
		if (saveAs && named.url)
			said.push(translate('schemaNote.saveBeside', { file: saveAs }));
	}
	if (refs.length)
		said.push(
			translate(load ? 'schemaNote.partlyAt' : 'schemaNote.partly', {
				files: namedLeftOut(refs.map(marked), NAMED_REFS)
			})
		);
	if (why && load?.url !== named?.url) said.push(why);
	return partsOf(said.join(' '));
}

/** Says what `left` leaves out as one text. */
export const schemaNote = (
	left: SchemaLeftOut,
	words?: { translate?: Translate; locale?: string }
): string =>
	schemaNoteParts(left, words)
		.map((p) => p.text)
		.join('');
