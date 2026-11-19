// Remembers the files and folders a reader opened, across visits. IndexedDB, because it
// stores file handles as they are; localStorage holds only text.
import { inStore } from '#web/idb.ts';

export interface Entry {
	id: string;
	kind: 'file' | 'folder';
	name: string;
	handle: FileSystemFileHandle | FileSystemDirectoryHandle;
	/** Holds, for a single file, its hints and CSS, once picked or saved beside it. */
	hints?: FileSystemFileHandle;
	css?: FileSystemFileHandle;
	/** Holds, for a single file, its JSON Schema, picked with it. */
	schema?: FileSystemFileHandle;
	/** Holds, for a single file, its labels files picked with it, by language. */
	labels?: Record<string, FileSystemFileHandle>;
	/** Holds, for a single file, its own labels in every language, picked with it or saved beside it. */
	ownLabels?: FileSystemFileHandle;
	openedAt: number;
}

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

/** Finds the entry already holding this file or folder, so opening it again doesn't list it twice. */
export async function findEntry(
	handle: FileSystemHandle
): Promise<Entry | undefined> {
	for (const e of await listEntries())
		if (await e.handle.isSameEntry(handle)) return e;
	return undefined;
}
