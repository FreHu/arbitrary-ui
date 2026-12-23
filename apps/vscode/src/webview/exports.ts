// Gives the toolbar's Export what it takes from the extension: the page's code, which the webview may not
// fetch, and the files beside the data.
import type { ToolbarExports } from '@arbitrary-ui/viewer/preview-page/toolbar';

/** Holds what the extension reads for an export. */
export interface ExportReads {
	/** Reads the page's script and styles, as the extension ships them. */
	runtime(): Promise<Record<'js' | 'css', Uint8Array>>;
	/** Lists every file at and below the shown file's folder, whatever reads it. */
	list(): Promise<string[]>;
	/** Reads a file by its path from that folder. */
	read(path: string): Promise<Blob | undefined>;
}

/** Makes the toolbar's exports of what the extension reads; the page's code is asked for once. */
export function exportsThrough(host: ExportReads): ToolbarExports {
	let code: Promise<{ js: string; css: string }> | undefined;
	const load = async () => {
		const { js, css } = await host.runtime();
		const text = new TextDecoder();
		return { js: text.decode(js), css: text.decode(css) };
	};
	return {
		runtime: () =>
			(code ??= load().catch((e: unknown) => {
				// The next export asks again.
				code = undefined;
				throw e;
			})),
		folder: async () => ({
			files: await host.list(),
			read: async (path) => {
				const file = await host.read(path);
				return file && new Uint8Array(await file.arrayBuffer());
			}
		})
	};
}
