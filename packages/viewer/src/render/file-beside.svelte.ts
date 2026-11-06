import type { RenderSettings } from './context';

/**
 * A file beside the data, read through the host (RenderSettings.localFile) when `path()` names
 * one: its bytes as a blob: URL, which the page may show and play, or `missing` when there's no
 * folder or no such file. Create it in a component; the URL goes when the path changes or the
 * component does.
 */
export class FileBeside {
	url = $state<string>();
	blob = $state.raw<Blob>();
	missing = $state(false);

	constructor(s: RenderSettings, path: () => string | undefined) {
		$effect(() => {
			const p = path();
			this.url = undefined;
			this.blob = undefined;
			this.missing = false;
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
				.catch(() => {
					if (!gone) this.missing = true;
				});
			return () => {
				gone = true;
				if (made) URL.revokeObjectURL(made);
			};
		});
	}
}
