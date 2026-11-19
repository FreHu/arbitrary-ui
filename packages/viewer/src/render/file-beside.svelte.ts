import { messageOf } from '@arbitrary-ui/core/infer/guards';
import type { RenderSettings } from './context';

/**
 * Reads a file beside the data through the host (RenderSettings.localFile) when `path()` names
 * one: its bytes as a blob: URL, which the page may show and play, `missing` when there's no
 * folder or no such file, or `failed` with why when the host couldn't read it. Create it in a
 * component; the URL goes when the path changes or the component does.
 */
export class FileBeside {
	url = $state<string>();
	blob = $state.raw<Blob>();
	missing = $state(false);
	/** Says why the host couldn't read it (a folder's permission taken back, a read error): not missing. */
	failed = $state<string>();

	constructor(s: RenderSettings, path: () => string | undefined) {
		$effect(() => {
			const p = path();
			this.url = undefined;
			this.blob = undefined;
			this.missing = false;
			this.failed = undefined;
			if (!p) return;
			const read = s.localFile?.(p);
			if (!read) {
				this.missing = true;
				return;
			}
			let gone = false;
			let made: string | undefined;
			read
				.then((b) => {
					if (gone) return;
					if (!b) {
						this.missing = true;
						return;
					}
					this.blob = b;
					this.url = made = URL.createObjectURL(b);
				})
				.catch((e: unknown) => {
					if (!gone) this.failed = messageOf(e);
				});
			return () => {
				gone = true;
				if (made) URL.revokeObjectURL(made);
			};
		});
	}
}
