// Reads several data files on disk as one comparison, as the app opens files together.
import { basename, dirname, join } from 'node:path';
import {
	openTogether,
	type Together,
	type TogetherFile
} from '@arbitrary-ui/core/input/open-together';
import { isAuiFile, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import {
	folderAuiOf,
	fsReader,
	maskWarnings,
	readDataFile
} from './export-file';

/** Says which masks of the comparison's own aui file, or of --options, hide nothing in it, as warning lines. */
export const ownMaskWarnings = (
	{ auiName = '', auiText }: Pick<Together, 'auiName' | 'auiText'>,
	flag: string | undefined,
	value: unknown,
	auiOptions: AuiOptions
): string[] => [
	...maskWarnings(auiName, auiText, value, auiOptions),
	...maskWarnings('--options', flag, value, auiOptions)
];

/**
 * Opens the files `paths` name together, in the order given. An aui file among them is the comparison's; with
 * `sidecars`, each data file's own beside it applies to its part, and the `aui.json` in each one's folder.
 * Stops on a comparison's aui file that isn't JSON. `warnings` name what was left out, and what the aui files
 * say wrong.
 */
export async function filesTogether(
	paths: readonly string[],
	{ sidecars }: { sidecars: boolean }
): Promise<{ files: TogetherFile[]; together: Together; warnings: string[] }> {
	const dataPaths = paths.filter((p) => !isAuiFile(basename(p)));
	const folders = sidecars ? folderAuiOf(dataPaths) : [];
	// Each file's path is written as folderAuiOf writes the folders': an aui.json the folders' layers
	// read is left out of the files combined (openTogether).
	// Read as export reads data: a UTF-16 or Windows-1250 CSV decoded, not taken as UTF-8.
	const files: TogetherFile[] = await Promise.all(
		paths.map(async (p) => ({
			name: basename(p),
			...(await readDataFile(p)),
			path: p
		}))
	);
	if (sidecars)
		for (const p of dataPaths) {
			const name = sidecarNames(basename(p)).aui;
			const path = join(dirname(p), name);
			if (files.some((f) => f.path === path)) continue;
			const text = await fsReader(dirname(p)).read(name);
			if (text !== undefined) files.push({ name, text, path });
		}
	// Files of one kind that open as a list together (images: a gallery) are compared here.
	const together = openTogether(files, { folders, keyed: true, inOrder: true });
	if (together.auiInvalid) {
		const said = together.problems.filter((p) => p.name === together.auiName);
		throw new Error(
			`${together.auiName}: not JSON. ${said.map((p) => p.error).join(' ')}`
		);
	}
	return {
		files,
		together,
		warnings: [...together.skipped, ...together.problems].map(
			(p) => `${p.name}: ${p.error}`
		)
	};
}
