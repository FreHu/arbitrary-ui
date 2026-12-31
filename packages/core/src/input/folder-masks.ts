// Finds the masks a folder's `aui.json` sets that hide nothing in any file of the folder. One that hides
// nothing in the document open may be meant for another file, so the others are read before it is said.
import { formatCount } from '../i18n/intl';
import { t, uiLanguage } from '../i18n/language.svelte';
import { readAui, type AuiFile, type AuiOptions } from '../infer/aui';
import { MarkdownDoc } from '../infer/markdown';
import { unusedMasks, withFilesRead } from '../infer/unused-masks';
import { baseName } from './file-name';
import { matchesName } from './file-pattern';
import type { ReadBytes } from './text-in';
import { optionsBeside, readData } from './masked-file';
import type { FolderAui } from './read-beside';
import { FOLDER_AUI, isDataFile } from './sidecar';

/** Caps what is read of a folder to look for the masks' fields: past it, the note counts the files read. */
const MAX_READ = 16 * 1024 * 1024;

/** Lists the keys an aui file masks. */
const masksIn = (file: AuiFile) =>
	Object.keys(file).filter((k) => file[k].mask);

/**
 * Says which masks of a folder's `aui.json` hide nothing in the files they apply to, a sentence each.
 * `names` lists the folder's files, read by `read` one after another only until every mask has matched:
 * `open` first, the document shown. An entry that matches no file is unusedEntryNotes' to say.
 */
export async function unusedFolderMaskNotes(
	{ path, text }: FolderAui,
	names: readonly string[],
	read: ReadBytes,
	open: string,
	locale?: string
): Promise<string[]> {
	const { file, entries = [] } = readAui(text);
	const layers: {
		match?: string | string[];
		left: string[];
		checked: number;
	}[] = [{ file }, ...entries].map((l) => ({
		...('match' in l && { match: l.match }),
		left: masksIn(l.file),
		checked: 0
	}));
	if (!layers.some((l) => l.left.length)) return [];

	let bytesRead = 0;
	const known = new Map<
		string,
		Promise<{ value: unknown; auiOptions: AuiOptions } | undefined>
	>();
	const load = async (name: string) => {
		const bytes = await read(name);
		if (!bytes) return undefined;
		bytesRead += bytes.length;
		const { auiOptions } = await optionsBeside(name, read);
		const data = await readData(name, bytes, auiOptions, locale);
		return data && { value: data.value, auiOptions };
	};
	/** Reads a file once; a file that can't be read tells nothing. */
	const loaded = (name: string) => {
		const at = known.get(name) ?? load(name).catch(() => undefined);
		known.set(name, at);
		return at;
	};

	const files = names.filter((n) => isDataFile(n));
	for (const name of [open, ...files.filter((n) => n !== open)]) {
		const here = layers.filter(
			(l) => l.left.length && (!l.match || matchesName([l.match].flat(), name))
		);
		if (!here.length) continue;
		if (bytesRead > MAX_READ) break;
		const found = await loaded(name);
		if (!found) continue;
		let { value } = found;
		if (value instanceof MarkdownDoc) {
			const embedded = new Map<string, unknown>();
			for (const b of value.blocks)
				if (b.kind === 'embed' && files.includes(b.path))
					embedded.set(b.path, (await loaded(b.path))?.value);
			value = withFilesRead(value, (_, p) => embedded.get(p));
		}
		for (const l of here) {
			l.checked++;
			l.left = unusedMasks(l.left, value, found.auiOptions).map((m) => m.name);
		}
	}
	return layers.flatMap(({ left, checked }) =>
		checked
			? left.map((pattern) =>
					t('aui.maskFolderUnused', {
						file: baseName(path) || FOLDER_AUI,
						pattern,
						count: checked,
						n: formatCount(checked, uiLanguage())
					})
				)
			: []
	);
}
