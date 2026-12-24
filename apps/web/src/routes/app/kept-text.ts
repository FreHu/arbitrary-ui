// Keeps the reader's own text for the next visit: typed, pasted, handed over by the extension, an
// example edited away, or files opened once with no handle to read them again. A file the browser
// remembers comes back from its handle, or waits for permission; its text is never copied here, so
// forgetting the file leaves nothing of it behind. Nor is a token (a JWT): whoever holds one can use it.
import { readToken } from '@arbitrary-ui/core/infer/formats/token';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { ViewEdits } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
import type { ShownDoc, ShownInit, Written } from './shown-doc.svelte.ts';
import {
	arrayOf,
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
}

const isKept = (v: unknown): v is KeptText =>
	typeof v === 'object'
	&& v !== null
	&& typeof (v as KeptText).text === 'string'
	&& ['string', 'undefined'].includes(typeof (v as KeptText).name);

/** Returns the text the last visit kept, dropping what older versions kept under their keys. */
export function loadKeptText(): KeptText | null {
	for (const key of OLD_KEYS) if (load(key) !== null) remove(key);
	const kept = loadJson(KEPT_TEXT, isKept, null);
	if (!kept || !readToken(kept.text)) return kept;
	// Kept by a version that kept tokens too.
	remove(KEPT_TEXT);
	return null;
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
}

/** Decides what of the document shown is kept for the next visit; undefined keeps nothing. */
export function toKeep(doc: Keepable): KeptText | undefined {
	if (doc.fromRemembered || doc.text === doc.aboutOpened) return undefined;
	if (doc.text.length > MAX_KEPT_CHARS) return undefined;
	if (readToken(doc.text)) return undefined;
	return doc.name ? { text: doc.text, name: doc.name } : { text: doc.text };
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
	keep(KEPT_TEXT, kept && JSON.stringify(kept));

/**
 * Writes what the reader wrote on `doc`, whole, for the next visit; undefined keeps nothing. The answers on
 * images from the web stay out: a yes given once would load them on a later visit, unasked.
 */
export const writtenToKeep = (
	doc: Pick<ShownDoc, 'fromRemembered' | 'written' | 'auiAround'>
): string | undefined =>
	doc.fromRemembered
		? undefined
		: stringify({
				written: { ...doc.written, imageAnswers: undefined },
				auiAround: doc.auiAround
			});

/** Holds what writtenToKeep writes: Written as its JSON has it. */
interface KeptWritten {
	written: Partial<Omit<Written, 'viewEdits' | 'imageAnswers'>> & {
		viewEdits?: ReturnType<ViewEdits['toJSON']>;
	};
	auiAround: ShownDoc['auiAround'];
}

const isWritten = (v: unknown): v is KeptWritten =>
	isPlainObject(v)
	&& isPlainObject(v.written)
	&& isPlainObject(v.auiAround)
	&& arrayOf(isPlainObject)(v.written.viewEdits ?? []);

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
