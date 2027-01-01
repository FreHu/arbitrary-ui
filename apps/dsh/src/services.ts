// What the mounted viewer asks of the Host: files beside the document and links to other files.
import type { LinkHow, LinkOpened } from '@arbitrary-ui/viewer/render/links';
import { embedsByName } from '@arbitrary-ui/core/infer/markdown/markdown-embeds';
import type { LinkPlace } from '@arbitrary-ui/core/input/follow-link';
import type { LoadedDocument } from './loader';

export interface ViewerServices {
	/** Reads a file the data names (an image, a sound, an embedded data file). */
	localFile(
		file: LoadedDocument,
		path: string,
		signal?: AbortSignal
	): Promise<Blob | undefined>;
	/** Lists the files at and below the document's folder the viewer can embed. */
	filesBeside(file: LoadedDocument, signal?: AbortSignal): Promise<string[]>;
	/** Lists every file there, whatever reads it, for an export to carry those the document names. */
	everyFileBeside(
		file: LoadedDocument,
		signal?: AbortSignal
	): Promise<string[]>;
	/** Reads the script and styles an exported page holds. */
	runtime(): Promise<{ js: string; css: string }>;
	/** Says what links in the document lead to. */
	linkPlaces(
		file: LoadedDocument,
		hrefs: readonly string[]
	): Promise<readonly LinkPlace[]>;
	/** Opens a path link in the document. */
	openLink(
		file: LoadedDocument,
		href: string,
		how?: LinkHow,
		signal?: AbortSignal
	): Promise<LinkOpened>;
	/** Reads the file again, whole for a big file the reader chose Read all for. */
	reload(
		file: LoadedDocument,
		options?: { whole?: boolean },
		signal?: AbortSignal
	): Promise<LoadedDocument>;
	/** Reads the files beside the document again, not the document. */
	readBeside(
		file: LoadedDocument,
		signal?: AbortSignal
	): Promise<LoadedDocument['sidecars']>;
	/** Calls `onChange` when one of the files at `paths` changes on disk, appears or goes, until `signal` aborts. */
	watchBeside(
		file: LoadedDocument,
		paths: readonly string[],
		signal: AbortSignal,
		onChange: () => void
	): Promise<void>;
	/** Writes the data file's new text against the version the viewer read. */
	writeText(
		file: LoadedDocument,
		text: string,
		signal?: AbortSignal
	): Promise<{ version?: string }>;
	/** Writes the view's new aui text beside the data file and its folder aui files. */
	writeAui(
		file: LoadedDocument,
		request: {
			auiName: string;
			own?: { text: string; version?: string; whole?: boolean };
			folders: {
				path: string;
				text: string;
				version?: string;
				whole?: boolean;
			}[];
		},
		signal?: AbortSignal
	): Promise<{
		own?: { version?: string };
		folders: Record<string, { version?: string }>;
		failed?: { code?: string; message: string };
	}>;
}

/** Gives an export the files beside `file`. One past the Host's limit is listed and can't be read, so the export names it. */
export const folderBeside = async (
	services: Pick<ViewerServices, 'everyFileBeside' | 'localFile'>,
	file: LoadedDocument
) => ({
	files: await services.everyFileBeside(file),
	read: async (path: string) => {
		const data = await services.localFile(file, path);
		return data && new Uint8Array(await data.arrayBuffer());
	}
});

/** Keeps the files the viewer can embed from a folder listing. */
export const embedsBeside = (paths: readonly string[]) =>
	paths.filter((path) => embedsByName(path));
