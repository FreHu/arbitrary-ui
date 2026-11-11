// The files and folders a reader opened, remembered across visits. IndexedDB, because it
// stores file handles as they are; localStorage holds only text.

export interface Entry {
	id: string;
	kind: 'file' | 'folder';
	name: string;
	handle: FileSystemFileHandle | FileSystemDirectoryHandle;
	/** For a single file: its hints and CSS, once picked or saved beside it. */
	hints?: FileSystemFileHandle;
	css?: FileSystemFileHandle;
	/** For a single file: its JSON Schema, picked with it. */
	schema?: FileSystemFileHandle;
	/** For a single file: its labels files picked with it, by language. */
	labels?: Record<string, FileSystemFileHandle>;
	/** For a single file: its own labels in every language, picked with it or saved beside it. */
	ownLabels?: FileSystemFileHandle;
	openedAt: number;
}

const DB = 'arbitrary-ui';
const STORE = 'entries';

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const r = indexedDB.open(DB, 1);
		r.onupgradeneeded = () =>
			r.result.createObjectStore(STORE, { keyPath: 'id' });
		r.onsuccess = () => resolve(r.result);
		r.onerror = () => reject(r.error);
	});
}

async function run<T>(
	mode: IDBTransactionMode,
	act: (s: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const r = act(db.transaction(STORE, mode).objectStore(STORE));
			r.onsuccess = () => resolve(r.result);
			r.onerror = () => reject(r.error);
		});
	} finally {
		db.close();
	}
}

/** Most recently opened first. */
export async function listEntries(): Promise<Entry[]> {
	const all = await run<Entry[]>('readonly', (s) => s.getAll());
	return all.sort((a, b) => b.openedAt - a.openedAt);
}

export const putEntry = (e: Entry) => run('readwrite', (s) => s.put(e));

export const deleteEntry = (id: string) =>
	run('readwrite', (s) => s.delete(id));

/** The entry already holding this file or folder, so opening it again doesn't list it twice. */
export async function findEntry(
	handle: FileSystemHandle
): Promise<Entry | undefined> {
	for (const e of await listEntries())
		if (await e.handle.isSameEntry(handle)) return e;
	return undefined;
}
