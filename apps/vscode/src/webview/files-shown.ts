// Works out what a `files` message shows, the files compared, without VS Code's API or a mounted
// viewer: main.ts tells the host what it says and mounts what shows.
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import {
	auiFilesUsed,
	ownMasks
} from '@arbitrary-ui/core/input/sidecar-options';
import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import type { DocShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import type { ComparedFiles } from '@arbitrary-ui/viewer/export/export-document';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { readFile } from '@arbitrary-ui/core/input/decode';
import type { FilesMessage } from '../protocol';

/** Holds what files compared show (core's openTogether), with the ones left out. */
export type FilesShown = Omit<
	Extract<DocShown<TextRange & { file: number }>, { unreadable?: undefined }>,
	'sources'
> & {
	/** Says nothing: Save view writes a comparison's edits into one file. */
	sources?: undefined;
	skipped: SkippedFile[];
};

type SentFile = FilesMessage['files'][number];

/**
 * Reads the bytes of a compared file for a zip, which hands over the files themselves. Refuses where they no
 * longer read as what is compared: a mask that hides nothing in one version may hide a value in the next.
 */
export async function comparedFile(
	f: SentFile,
	read: (name: string) => Promise<Blob | undefined>,
	language: string
): Promise<Uint8Array> {
	const data = await read(f.name);
	const again =
		data
		&& (await readFile(
			new File([data], f.name, { lastModified: f.modified ?? 0 }),
			undefined,
			language,
			{ whole: true }
		));
	if (again?.decoded.text !== f.text)
		throw new Error(t('app.exportFileChanged', { file: f.name }));
	return new Uint8Array(await data!.arrayBuffer());
}

/**
 * Works out what files compared show: Alt+click selects in the file a value came from. `bytesOf` reads one of
 * them for a zip.
 */
export function filesShown(
	m: FilesMessage,
	bytesOf: (f: SentFile) => Promise<Uint8Array>
): FilesShown {
	const together = openTogether(m.files, {
		folders: m.folderAui,
		inOrder: m.inOrder
	});
	return {
		doc: {
			text: together.text,
			...(together.name && { name: together.name }),
			auiOptions: together.optionsIn(m.language),
			// Always named: the viewer keeps what a change leaves out.
			fileOptions: together.statedIn(m.language),
			css: '',
			auiInvalid: together.auiInvalid,
			auiName: m.auiName,
			auiFiles: auiFilesUsed(together.optionSources),
			ownMasks: ownMasks(together.optionSources),
			...(together.rules && { rulesFrom: together.rules }),
			...(together.tokens && { tokens: together.tokens }),
			files: {
				auiText: together.auiText ?? '',
				...(together.auiName && { auiName: together.auiName }),
				folderAui: m.folderAui,
				...(m.state.kind === 'compare' && { title: m.state.title }),
				comparison: {
					// An aui file has no bytes of its own here: its text is sent as it is written.
					files: m.files.map((f): ComparedFiles['files'][number] =>
						f.fromBytes === undefined ? f : { ...f, bytesOf: () => bytesOf(f) }
					),
					text: together.text,
					auiText: together.auiText ?? '',
					unread: together.skipped
				}
			}
		},
		skipped: together.skipped,
		problems: together.problems,
		sourceOf: (_, path) => {
			const hit = together.sourceAt(path);
			if (hit && m.files[hit.index].fromBytes) return { reveal: path };
			return hit?.range && { file: hit.index, ...hit.range };
		}
	};
}
