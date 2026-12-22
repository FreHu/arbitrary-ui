// Keeps the reader's own text for the next visit: typed, pasted, handed over by the extension, an
// example edited away, or files opened once with no handle to read them again. A file the browser
// remembers comes back from its handle, or waits for permission; its text is never copied here, so
// forgetting the file leaves nothing of it behind.
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import type { ShownDoc, ShownInit } from './shown-doc.svelte.ts';
import {
	load,
	loadJson,
	remove,
	trySave
} from '@arbitrary-ui/core/input/storage';

/** Names where the text is kept, with the name it reads as. */
export const KEPT_TEXT = 'arbitrary-ui:own-text';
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
	return loadJson(KEPT_TEXT, isKept, null);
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
	return doc.name ? { text: doc.text, name: doc.name } : { text: doc.text };
}

/**
 * Keeps `kept` for the next visit, or removes what was kept: an older text mustn't come back when
 * this one isn't kept (too big, storage full, a remembered file's).
 */
export function keepText(kept: KeptText | undefined) {
	if (!kept || !trySave(KEPT_TEXT, JSON.stringify(kept))) remove(KEPT_TEXT);
}

/** Writes the schema beside `doc`'s text as kept for the next visit, with the files it refers to; '' for none, or one too big. */
export function schemaToKeep(
	doc: Pick<ShownDoc, 'schemaText' | 'schemaPath' | 'schemaRefFiles'>
): string {
	if (!doc.schemaText.trim()) return '';
	const kept = JSON.stringify({
		text: doc.schemaText,
		path: doc.schemaPath,
		files: doc.schemaRefFiles
	});
	return kept.length > MAX_KEPT_CHARS ? '' : kept;
}

/** Reads what schemaToKeep wrote back into what a document starts with. */
export function keptSchema(kept: string | null): ShownInit {
	if (!kept) return {};
	try {
		const { text, path, files } = JSON.parse(kept) as Record<string, unknown>;
		if (typeof text !== 'string') return {};
		return {
			schemaText: text,
			...(typeof path === 'string' && { schemaPath: path }),
			...(isPlainObject(files) && {
				schemaRefFiles: files as Record<string, string>
			})
		};
	} catch {
		return {};
	}
}

/** Forgets the text kept: the document closed. */
export const forgetKeptText = () => remove(KEPT_TEXT);
