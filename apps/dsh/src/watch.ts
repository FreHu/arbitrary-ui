// Watches one file for changes made outside this tab's writes.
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
