// Words for a file beside the data that can't be shown: not in the folder, or there but unreadable.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';

/** Holds what a `FileBeside` found: `failed` is why the host couldn't read it, `missing` that it isn't there. */
export interface LocalFileState {
	missing?: boolean;
	failed?: string;
}

/** Says why the file at `path` isn't shown and what to do next: `reason` is why it couldn't be read, none when it isn't there. */
export function localFileProblem(path: string, reason?: string): string {
	return reason === undefined
		? t('value.localMissing', { path })
		: t('value.localUnreadable', { path, reason: reasonOf(reason) });
}

/** Says why the file at `path` isn't shown, or nothing when it is fine. */
export function localFileTitle(
	path: string,
	state: LocalFileState
): string | undefined {
	if (state.failed) return localFileProblem(path, state.failed);
	return state.missing ? localFileProblem(path) : undefined;
}

/** Names an image that stands in the text where its file isn't shown. */
export function localImageCaption(name: string, unreadable: boolean): string {
	return unreadable
		? t('value.markdownImageUnreadable', { name })
		: t('value.markdownImageMissing', { name });
}
