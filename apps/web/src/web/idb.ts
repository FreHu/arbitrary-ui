// Wraps one IndexedDB object store, opened for each use and closed after.

/**
 * Runs `act` on `store` of database `name` in one transaction and resolves with its request's
 * result once the transaction commits. The store is made on first open, with `options`.
 */
export async function inStore<T>(
	name: string,
	store: string,
	mode: IDBTransactionMode,
	act: (s: IDBObjectStore) => IDBRequest<T>,
	options?: IDBObjectStoreParameters
): Promise<T> {
	const db = await new Promise<IDBDatabase>((resolve, reject) => {
		const r = indexedDB.open(name, 1);
		r.onupgradeneeded = () => r.result.createObjectStore(store, options);
		r.onsuccess = () => resolve(r.result);
		r.onerror = () => reject(r.error);
	});
	try {
		return await new Promise<T>((resolve, reject) => {
			const tx = db.transaction(store, mode);
			const r = act(tx.objectStore(store));
			tx.oncomplete = () => resolve(r.result);
			tx.onerror = () => reject(r.error ?? tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}
