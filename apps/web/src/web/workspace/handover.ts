// Carries files from the landing page into the app. The landing page takes them, picked or dropped,
// and moves to the app without leaving the page; the app opens them as a drop on it.
import { settleAll } from '@arbitrary-ui/core/input/settle';
import type { Drop } from './drop.ts';

/** Tells whether File System Access exists; it does in Chromium browsers only. */
export const supported = () =>
	typeof window !== 'undefined' && 'showOpenFilePicker' in window;

/** Holds the files handed over and not yet taken. */
let waiting: Drop | undefined;

/** Keeps `drop` for the app to open once it starts. */
export function handOver(drop: Drop): void {
	waiting = drop;
}

/** Takes the files handed over, once: a later visit to the app doesn't open them again. */
export function takeHandedOver(): Drop | undefined {
	const drop = waiting;
	waiting = undefined;
	return drop;
}

/**
 * Asks for files with the browser's file picker and wraps them as a drop of handles, so the app
 * remembers them as Open files… does. Any kind of file: the plugins that add kinds load with the
 * app, not here. Returns undefined when cancelled.
 */
export async function pickAsDrop(): Promise<Drop | undefined> {
	let handles: FileSystemFileHandle[];
	try {
		// The app's picker's id: both start in the folder picked from last.
		handles = await window.showOpenFilePicker({
			id: 'open-files',
			multiple: true
		});
	} catch {
		return undefined; // cancelled
	}
	// What the app reads once when a file isn't one it can keep; one it can't read stays out.
	const { read } = await settleAll(
		handles,
		(h) => h.name,
		(h) => h.getFile()
	);
	return {
		kind: 'handles',
		handles: handles.map((h) => Promise.resolve(h)),
		files: read
	};
}
