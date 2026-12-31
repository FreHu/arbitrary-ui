// Keeps the reader's own text for the next visit: typed, pasted, handed over by the extension, an
// example edited away, or files opened once with no handle to read them again. A file the browser
// remembers comes back from its handle, or waits for permission; its text is never copied here, so
// forgetting the file leaves nothing of it behind. Nor is a token (a JWT), alone or compared: whoever holds one can use it.
import { readToken } from '@arbitrary-ui/core/infer/formats/token';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { parseJsonString, stringify } from '@arbitrary-ui/core/infer/json';
import { ViewEdits } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
import { isKeptChoices } from '@arbitrary-ui/viewer/document/view-choices.svelte.ts';
import type {
	OpenedAs,
	ShownDoc,
	ShownInit,
	Written
} from './shown-doc.svelte.ts';
import {
	load,
	loadJson,
	remove,
	trySave
} from '@arbitrary-ui/core/input/storage';

/** Names where the text is kept, with the name it reads as. */
export const KEPT_TEXT = 'arbitrary-ui:own-text';
/** Names where what the reader wrote on that text is kept (Written), with the aui files around it. */
export const KEPT_WRITTEN = 'arbitrary-ui:own-written';
/** Names where older versions kept the text's options, its CSS and the aui files around it, each by itself. */
const OLD_WRITTEN = {
	aui: 'arbitrary-ui:aui',
	css: 'arbitrary-ui:css',
	around: 'arbitrary-ui:aui-around'
};
/**
 * Lists the keys older versions kept the text and its name under. They copied a remembered file's
 * text too, which a later Forget never removed, so what they hold is dropped rather than trusted.
 */
const OLD_KEYS = ['arbitrary-ui:text', 'arbitrary-ui:edited-from'];

/** localStorage holds ~5 MB per origin; bigger documents are not kept. */
export const MAX_KEPT_CHARS = 2_000_000;

/** Holds the text kept, and the file name it reads as (`report.md` reads as markdown). */
export interface KeptText {
	text: string;
	name?: string;
	/** Names the files it was opened from, for the page to show. */
	openedAs?: OpenedAs;
}

const isKept = (v: unknown): v is KeptText =>
	typeof v === 'object'
	&& v !== null
	&& typeof (v as KeptText).text === 'string'
	&& ['string', 'undefined'].includes(typeof (v as KeptText).name)
	&& isOpenedAs((v as KeptText).openedAs);

const isOpenedAs = (v: unknown) =>
	v === undefined
	|| (isPlainObject(v)
		&& typeof v.shown === 'string'
		&& typeof v.title === 'string');

/** Returns the text the last visit kept, dropping what older versions kept under their keys. */
export function loadKeptText(): KeptText | null {
	for (const key of OLD_KEYS) if (load(key) !== null) remove(key);
	const kept = loadJson(KEPT_TEXT, isKept, null);
	if (!kept || !(readToken(kept.text) || comparesTokens(kept.text)))
		return kept;
	// Kept by a version that kept tokens too.
	remove(KEPT_TEXT);
	return null;
}

/** Tells whether `text` is what an older version kept of files compared, one of them a token. */
function comparesTokens(text: string): boolean {
	const { auiAround } = loadJson(KEPT_WRITTEN, isWritten, NOTHING_WRITTEN);
	if (!auiAround.compared) return false;
	const sides = parseJsonString(text);
	const compared = new Set(auiAround.compared.map((place) => place.key));
	return (
		isPlainObject(sides)
		// Still those files: typed over since, the text is the reader's own, a token among its fields or not.
		&& Object.keys(sides).every((key) => compared.has(key))
		&& Object.values(sides).some((v) => typeof v === 'string' && !!readToken(v))
	);
}

/** Describes the document shown, as far as keeping its text goes. */
export interface Keepable {
	text: string;
	/** Holds the text of a document about files picked or dropped (a song): only they can play it. */
	aboutOpened: string | undefined;
	/** Says a file the browser remembers is behind it: open, or compared. */
	fromRemembered: boolean;
	/** Names the file the text reads as, where it has one of its own. */
	name: string | undefined;
	/** Names the files it was opened from, where it was. */
	openedAs?: OpenedAs;
	/** Holds the files compared, where it is a comparison: a token among them goes unkept, as one alone does. */
	comparison?: ShownDoc['comparison'];
}

/** Tells whether one of the files compared is a token alone. */
const hasToken = (comparison: Keepable['comparison']) =>
	!!comparison?.files.some((f) => {
		// A file read from its bytes is no text.
		if ('decoded' in f) return !f.value && !!readToken(f.decoded.text);
		return !f.fromBytes && !!readToken(f.text);
	});

/** Decides what of the document shown is kept for the next visit; undefined keeps nothing. */
export function toKeep(doc: Keepable): KeptText | undefined {
	if (doc.fromRemembered || doc.text === doc.aboutOpened) return undefined;
	if (doc.text.length > MAX_KEPT_CHARS) return undefined;
	if (readToken(doc.text) || hasToken(doc.comparison)) return undefined;
	return {
		text: doc.text,
		...(doc.name && { name: doc.name }),
		...(doc.openedAs && { openedAs: doc.openedAs })
	};
}

/**
 * Keeps `kept` under `key` for the next visit, or removes what was kept: an older one mustn't come back
 * when this one isn't kept (too big, storage full, a remembered file's).
 */
export function keep(key: string, kept: string | undefined) {
	if (kept === undefined || !trySave(key, kept)) remove(key);
}

/** Keeps the text for the next visit. */
export const keepText = (kept: KeptText | undefined) =>
	keep(KEPT_TEXT, kept && stringify(kept));

/**
 * Writes what the reader wrote on `doc`, whole, for the next visit; undefined keeps nothing. The answers on
 * images from the web stay out: a yes given once would load them on a later visit, unasked. So do the renames, which
 * the options have followed: a text kept here is as good as saved.
 */
export const writtenToKeep = (
	doc: Pick<ShownDoc, 'fromRemembered' | 'written' | 'auiAround' | 'comparison'>
): string | undefined =>
	doc.fromRemembered || hasToken(doc.comparison)
		? undefined
		: stringify({
				written: {
					...doc.written,
					imageAnswers: undefined,
					renames: undefined,
					owed: undefined
				},
				auiAround: doc.auiAround
			});

/** Holds what writtenToKeep writes: Written as its JSON has it. */
interface KeptWritten {
	written: Partial<
		Omit<Written, 'viewEdits' | 'imageAnswers' | 'renames' | 'owed'>
	> & {
		viewEdits?: ReturnType<ViewEdits['toJSON']>;
	};
	auiAround: ShownDoc['auiAround'];
}

const isWritten = (v: unknown): v is KeptWritten =>
	isPlainObject(v)
	&& isPlainObject(v.written)
	&& isPlainObject(v.auiAround)
	&& isKeptChoices(v.written.viewEdits ?? []);

/** Holds what KEPT_WRITTEN reads as where nothing is kept there. */
const NOTHING_WRITTEN: KeptWritten = { written: {}, auiAround: {} };

/** Reads what writtenToKeep wrote back into what a document starts with. */
export function loadKeptWritten(): ShownInit {
	const { written, auiAround } = loadJson(KEPT_WRITTEN, isWritten, {
		written: {
			aui: load(OLD_WRITTEN.aui) ?? '',
			css: load(OLD_WRITTEN.css) ?? ''
		},
		auiAround: loadJson(OLD_WRITTEN.around, isPlainObject, {})
	});
	Object.values(OLD_WRITTEN).forEach(remove);
	return {
		auiAround,
		written: {
			...written,
			viewEdits: new ViewEdits(written.viewEdits)
		}
	};
}
