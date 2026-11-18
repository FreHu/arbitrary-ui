// What the reader picked in a preview that the next one opens with: the view, the display
// settings. The extension keeps it in its global state, as a webview's own storage may be
// cleared; the page starts with it on the body (`data-kept`) and posts each change back.
import type { ToHost } from '../protocol';

/** Read and written as the page's own storage is (core's `input/storage`). */
export interface Kept {
	load(key: string): string | null;
	save(key: string, value: string): void;
}

export function kept(post: (m: ToHost) => void): Kept {
	let values: Record<string, string> = {};
	try {
		const read: unknown = JSON.parse(document.body.dataset.kept ?? '{}');
		if (typeof read === 'object' && read !== null)
			values = Object.fromEntries(
				Object.entries(read).filter(([, v]) => typeof v === 'string')
			);
	} catch {
		// Nothing kept yet, or written by something else: start afresh.
	}
	return {
		load: (key) => values[key] ?? null,
		save(key, value) {
			if (values[key] === value) return;
			values[key] = value;
			post({
				type: 'keep',
				key,
				value
			});
		}
	};
}
