// Keeps the toolbar's picks in the plugin's storage, in one entry. Orca allows a plugin 120 messages
// in ten seconds, all its editors together, so an editor sends one as it opens.
import {
	kept,
	keptStrings,
	type Kept
} from '@arbitrary-ui/viewer/preview-page/kept';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { HostCall } from './whats-new';

/** Names the entry that holds every setting. */
const KEY = 'kept';

/**
 * Reads what the toolbar kept, and gives a store that writes each change into what is kept then, so
 * a tab never writes back what another one changed. Nothing is written over what couldn't be read.
 */
export async function keptInStorage(call: HostCall): Promise<Kept> {
	const read = async () => {
		const answer = await call('storage.get', { key: KEY });
		return keptStrings((answer as { value?: unknown } | undefined)?.value);
	};
	let start: Record<string, string>;
	try {
		start = await read();
	} catch {
		// What is kept is unknown: this tab starts with the defaults and keeps its picks to itself.
		return kept(undefined, () => {});
	}
	/** Holds the picks not written yet: those made in one go are written together. */
	let picked: Record<string, string> = {};
	let writing = Promise.resolve();
	const write = async () => {
		const changes = picked;
		picked = {};
		if (!Object.keys(changes).length) return;
		const value = { ...(await read()), ...changes };
		await call('storage.set', { key: KEY, value });
	};
	return kept(start, (key, value) => {
		picked[key] = value;
		const next = writing.then(write);
		writing = next.catch(() => {});
		inBackground(next);
	});
}
