// Words for a file beside the data that can't be shown: not there, or there but unreadable.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { reasonOf } from '@arbitrary-ui/core/infer/guards';
import type { RenderSettings } from './context';

/** Holds what a `FileBeside` found: `failed` is why the host couldn't read it, `missing` that it isn't there. */
export interface LocalFileState {
	missing?: boolean;
	failed?: string;
}

/** Holds what a message takes from the host: whether the data was opened without its folder. */
type Opened = Pick<RenderSettings, 'openedAlone'>;

/**
 * Says why the file at `path` isn't shown: `reason` is why it couldn't be read, none when it isn't there, which
 * for data opened by itself is for want of its folder. Without `named`, as in a gallery, the image goes unnamed.
 */
export function localFileProblem(
	s: Opened,
	path: string,
	reason?: string,
	{ named = true } = {}
): string {
	if (reason !== undefined) {
		const why = reasonOf(reason);
		return named
			? t('value.localUnreadable', { path, reason: why })
			: t('value.imageUnreadable', { reason: why });
	}
	if (s.openedAlone) return t('link.noFolder', { file: path });
	return named ? t('value.localMissing', { path }) : t('value.imageMissing');
}

/** Says why the file at `path` isn't shown, or nothing when it is fine. */
export function localFileTitle(
	s: Opened,
	path: string,
	state: LocalFileState
): string | undefined {
	if (state.failed) return localFileProblem(s, path, state.failed);
	return state.missing ? localFileProblem(s, path) : undefined;
}

/** Names an image that stands in the text where its file isn't shown. */
export function localImageCaption(name: string, unreadable: boolean): string {
	return unreadable
		? t('value.markdownImageUnreadable', { name })
		: t('value.markdownImageMissing', { name });
}
