// Forgets everything the app keeps between visits, so the next one starts as a first visit: the
// settings and layout in page storage, and the databases (the files and folders opened, the debug
// reports). The files on disk stay where they are: only their handles go. The license key stays.
import { LICENSE_KEY } from './license.svelte.ts';

const PREFIX = 'arbitrary-ui';

/** Deletes the database named `name`, resolving once it is gone or blocked by a page still using it. */
const deleteDatabase = (name: string) =>
	new Promise<void>((resolve, reject) => {
		const r = indexedDB.deleteDatabase(name);
		r.onsuccess = () => resolve();
		r.onblocked = () => resolve();
		r.onerror = () => reject(r.error ?? new Error(`Couldn't delete ${name}`));
	});

/** Forgets the app's settings, layout and remembered files and folders, keeping the license key. */
export async function startOver(storage: Storage = localStorage) {
	for (const key of Object.keys(storage))
		if (key.startsWith(`${PREFIX}:`) && key !== LICENSE_KEY)
			storage.removeItem(key);
	const databases = await indexedDB.databases();
	await Promise.all(
		databases
			.map((d) => d.name)
			.filter((n): n is string => !!n?.startsWith(PREFIX))
			.map(deleteDatabase)
	);
}
