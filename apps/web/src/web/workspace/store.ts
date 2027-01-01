// Remembers the files and folders a reader opened, across visits. IndexedDB, because it
// stores file handles as they are; localStorage holds only text.
import { inStore } from '#web/idb.ts';
import { inTime } from '#web/in-time.ts';

/** Holds what an entry remembers besides its handle. */
export interface EntryFields {
	id?: string;
	name?: string;
	/** Holds, for a single file, its aui file and CSS, once picked or saved beside it. */
	aui?: FileSystemFileHandle;
	css?: FileSystemFileHandle;
	/** Holds, for a single file, its JSON Schema, picked with it. */
	schema?: FileSystemFileHandle;
	/**
	 * Holds, for a single file, the aui files that keep the rules of the comparisons it was picked
	 * into, by the set of files compared (comparedKey).
	 */
	comparisonRules?: Record<string, FileSystemFileHandle>;
	openedAt?: number;
	/**
	 * Marks that the browser didn't hand its stored handle back right after storing it, though the
	 * file itself could be read (comesBack).
	 */
	lost?: boolean;
}

/** Pairs each kind of entry with the kind of handle it holds. */
export type Handled =
	| { kind: 'file'; handle: FileSystemFileHandle }
	| { kind: 'folder'; handle: FileSystemDirectoryHandle };

export type Entry = Required<Pick<EntryFields, 'id' | 'name' | 'openedAt'>>
	& EntryFields
	& Handled;
export type FolderEntry = Entry & { kind: 'folder' };

const DB = 'arbitrary-ui';
const STORE = 'entries';

const run = <T>(
	mode: IDBTransactionMode,
	act: (s: IDBObjectStore) => IDBRequest<T>
) => inStore(DB, STORE, mode, act, { keyPath: 'id' });

/** Lists the entries, most recently opened first. */
export async function listEntries(): Promise<Entry[]> {
	const all = await run<Entry[]>('readonly', (s) => s.getAll());
	return all.sort((a, b) => b.openedAt - a.openedAt);
}

export const putEntry = (e: Entry) => run('readwrite', (s) => s.put(e));

export const deleteEntry = (id: string) =>
	run('readwrite', (s) => s.delete(id));

/**
 * Sets how long a remembered handle has to answer, in ms. Chrome never answers for one it stored from
 * a folder it guards (one like `.claude` in the home folder): every call on it stays pending, unrejected.
 */
const ANSWERS_WITHIN = 2000;
/** Sets the same for an entry marked `lost`, which most likely won't. */
const LOST_ANSWERS_WITHIN = 250;

/** Waits for what the browser says of `e`'s handle; undefined when it fails or doesn't answer in time. */
export const answerOf = <T>(e: Entry, asked: Promise<T>) =>
	inTime(asked, e.lost ? LOST_ANSWERS_WITHIN : ANSWERS_WITHIN);

/** Tells whether the browser hands back the handle stored for the entry `id`, as the next visit gets it. */
export async function comesBack(id: string): Promise<boolean> {
	const stored = await run<Entry | undefined>('readonly', (s) => s.get(id));
	if (!stored) return true;
	// A refusal is an answer too.
	const answered = stored.handle.queryPermission({ mode: 'read' }).then(
		() => true,
		() => true
	);
	return !!(await inTime(answered, ANSWERS_WITHIN));
}

/**
 * Finds the entry already holding this file or folder, so opening it again doesn't list it twice.
 * Asks the handle `live` has of an entry on this visit before the stored one, which may never answer.
 */
export async function findEntry(
	handle: FileSystemHandle,
	live: (id: string) => Entry | undefined = () => undefined
): Promise<Entry | undefined> {
	const entries = (await listEntries()).map((e) => ({ ...e, ...live(e.id) }));
	// All at once: several that don't answer cost one wait.
	// eslint-disable-next-line no-restricted-syntax -- answerOf doesn't reject
	const same = await Promise.all(
		entries.map((e) => answerOf(e, e.handle.isSameEntry(handle)))
	);
	return entries.find((_, i) => same[i]);
}
