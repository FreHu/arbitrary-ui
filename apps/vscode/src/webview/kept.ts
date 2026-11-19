// Holds what the reader picked in a preview that the next one opens with: the view, the display
// settings. The extension keeps it in its global state, as a webview's own storage may be
// cleared; the page starts with it on the body (`data-kept`) and posts each change back.
import type { SettingsStore } from '@arbitrary-ui/viewer/settings.svelte.ts';
import type { ToHost } from '../protocol';

/** Is read and written as the page's own storage is (core's `input/storage`). */
export interface Kept extends SettingsStore {
	/** Takes what another preview changed meanwhile, which the extension sends (`kept`). */
	replace(values: Record<string, string>): void;
}

export function kept(post: (m: ToHost) => void): Kept {
	let values: Record<string, string> = {};
	try {
		values = strings(JSON.parse(document.body.dataset.kept ?? '{}'));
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
		},
		replace(next) {
			values = strings(next);
		}
	};
}

/** Gives the string values of what was kept: anything else is another version's, or none. */
function strings(read: unknown): Record<string, string> {
	if (typeof read !== 'object' || read === null) return {};
	return Object.fromEntries(
		Object.entries(read).filter(([, v]) => typeof v === 'string')
	);
}
