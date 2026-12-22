import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { AsyncValue } from './async-value.svelte';
import type { RenderSettings } from './context';
import { typedBlob } from './media-type';

type Read = { blob: Blob; url: string } | 'missing';

/**
 * Reads a file beside the data through the host (RenderSettings.localFile) when `path()` names
 * one: its bytes as a blob: URL, which the page may show and play, `missing` when there's no
 * folder or no such file, or `failed` with why when the host couldn't read it. Create it in a
 * component; the URL goes when the path changes or the component does.
 *
 * A file the host gives no media type gets the one its name says (typedBlob). `type` gives the blob that one
 * whatever the host gave it: a picked file has the system's. A frame that shows a blob by its type then can't be handed
 * HTML named `.pdf`, which would run in the page's own origin.
 */
export class FileBeside {
	readonly #read: AsyncValue<Read>;

	constructor(
		s: RenderSettings,
		path: () => string | undefined,
		type?: string
	) {
		this.#read = new AsyncValue(
			() => {
				const p = path();
				if (!p) return undefined;
				const read = s.localFile?.(p);
				if (!read) return Promise.resolve('missing' as const);
				return read.then((found) => {
					if (!found) return 'missing';
					// Copies nothing: a slice shares the bytes.
					const blob = type
						? found.slice(0, found.size, type)
						: typedBlob(found, p);
					return { blob, url: URL.createObjectURL(blob) };
				});
			},
			{
				dispose: (r) => {
					if (r !== 'missing') URL.revokeObjectURL(r.url);
				},
				report: false
			}
		);
	}

	get url() {
		const r = this.#read.current;
		return r === 'missing' ? undefined : r?.url;
	}
	get blob() {
		const r = this.#read.current;
		return r === 'missing' ? undefined : r?.blob;
	}
	get missing() {
		return this.#read.current === 'missing';
	}
	/** Says why the host couldn't read it (a folder's permission taken back, a read error): not missing. */
	get failed() {
		const e = this.#read.error;
		return e === undefined ? undefined : messageOf(e);
	}
}
