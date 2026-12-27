// Shows What's new in the editor after the plugin updated, inside the editor rather than as a
// notification (viewer's changelog/whats-new.svelte.ts). The version last shown (or installed) and
// the setting live in the plugin's own storage, which every editor of it shares. The version is the
// manifest's, which a release writes; the changelog is packed into the editor's script, as its one
// file has no lazy loading.
import { WhatsNew } from '@arbitrary-ui/viewer/changelog/whats-new.svelte.ts';
import { version } from '../plugin-source.json';
import changelog from '../../../CHANGELOG.md?raw';

/** Calls Orca's host, as `orca.host.call` does: the plugin's storage among its methods. */
export type HostCall = (method: string, params: object) => Promise<unknown>;

export const whatsNewInEditor = (call: HostCall) =>
	new WhatsNew({
		storage: {
			// A refused read fails `start`: taken for a fresh install, it would write over the version seen.
			get: async (key) =>
				(
					(await call('storage.get', { key })) as
						| { value?: unknown }
						| undefined
				)?.value,
			set: (key, value) => call('storage.set', { key, value })
		},
		running: version,
		changelog: () => Promise.resolve(changelog)
	});
