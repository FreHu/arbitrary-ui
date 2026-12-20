// Shows What's new over the preview after the extension updated, inside the page rather than as a
// notification. The host decides when (`whatsNew` in extension.ts); main.ts loads this module only
// then, so the changelog stays out of the preview's first load.
import { mount, unmount } from 'svelte';
import { parseChangelog } from '@arbitrary-ui/core/changelog/changelog';
import { whatsNewEntries } from '@arbitrary-ui/core/changelog/whats-new';
import ChangelogDialog from '@arbitrary-ui/viewer/changelog/ChangelogDialog.svelte';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import changelog from '../../../../CHANGELOG.md?raw';

/** Opens the dialog with the released versions after `since` up to `version`; none, nothing opens. */
export function showWhatsNew(since: string, version: string) {
	const entries = whatsNewEntries(parseChangelog(changelog), since, version);
	if (!entries.length) return;
	const dialog = mount(ChangelogDialog, {
		target: document.body,
		props: {
			entries,
			since: null,
			onclose: () => inBackground(unmount(dialog))
		}
	});
}
