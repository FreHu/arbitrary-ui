// Watches a file, and those beside it, for changes made outside this tab's writes.
import type { WorkspaceFiles } from './types';

/**
 * Calls `onChange` when the Host reports a version that isn't the current one. Writes made by
 * this tab update `currentVersion` before the Host's echo arrives, so they don't trigger a reload.
 */
export async function watchFile(
	remote: WorkspaceFiles,
	sessionId: string,
	path: string,
	signal: AbortSignal,
	currentVersion: () => string | undefined,
	onChange: () => void
): Promise<void> {
	const changes = remote.changes;
	if (typeof changes !== 'function') return;
	try {
		for await (const frame of changes.call(remote, sessionId, path, signal)) {
			if (signal.aborted) return;
			if (frame.kind !== 'change' || 'absent' in frame.change) continue;
			const known = currentVersion();
			if (known !== undefined && frame.change.version !== known) onChange();
		}
	} catch {
		// A Host without a watch, or a closed tab: stale edits still report the change.
	}
}

/**
 * Calls `onChange` when one of the files at `paths` was written, made or deleted since this last heard of
 * it. The Host reports a file each time something reads it too, so the same version again says nothing.
 * Its first report may call though nothing changed: only the caller knows what it read.
 */
export async function watchBeside(
	remote: WorkspaceFiles,
	sessionId: string,
	paths: readonly string[],
	signal: AbortSignal,
	onChange: () => void
): Promise<void> {
	const changes = remote.changes;
	if (typeof changes !== 'function') return;
	await Promise.all(
		paths.map(async (path) => {
			let last: string | undefined;
			try {
				for await (const frame of changes.call(
					remote,
					sessionId,
					path,
					signal
				)) {
					if (signal.aborted) return;
					if (frame.kind !== 'change') continue;
					const now =
						'absent' in frame.change ? 'absent' : `v ${frame.change.version}`;
					if (now === last) continue;
					last = now;
					onChange();
				}
			} catch {
				// A Host without a watch, or a closed tab: the file shows as it is when opened again.
			}
		})
	);
}
