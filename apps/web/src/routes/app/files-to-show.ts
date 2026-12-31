import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
import { aloneAuiFile } from '@arbitrary-ui/core/input/compared-aui';
import {
	namesApart,
	openTogether,
	type RulesFrom,
	type Together,
	type TogetherOptions
} from '@arbitrary-ui/core/input/open-together';
import { type ReadFile } from '@arbitrary-ui/core/input/decode';
import { uncertain } from '@arbitrary-ui/core/input/text-in';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	dataFilesAmong,
	optionsAmong,
	sidecarNames
} from '@arbitrary-ui/core/input/sidecar';
import type { FolderAui } from '@arbitrary-ui/core/input/read-beside';
import type { Loaded } from '#web/workspace/workspace.svelte.ts';
import type { Compared } from './exporting.svelte.ts';
import { namedByFolder } from './named-by-folder.ts';

/**
 * Names files opened together in a line: two by both names ("a + b"), more by the first and how many
 * others ("a and 10 more files"), so a gallery of a folder's images doesn't fill the title bar.
 */
export function namesTogether(names: readonly string[]): string {
	if (names.length <= 2) return names.join(' + ');
	const count = names.length - 1;
	return t('app.openedWithMore', {
		first: names[0],
		count,
		n: formatCount(count, undefined)
	});
}

/** Holds a document's text and what came beside it: an example's, a file's, files opened together. */
export type Content = Omit<Loaded, 'file' | 'unreadable'>;

/** Says what files opened or dropped together show. */
export type FilesShown = {
	/** Lists the files opened as what their bytes are, not what their names say. */
	misnamed: string[];
} & (
	| {
			/** Lists what couldn't be read; unset where the list shown stays as it is. */
			skipped?: SkippedFile[];
	  }
	| {
			/** Holds the document they make, and what came beside it. */
			content: Content;
			opened: ReadFile[];
			openedFolder?: string;
			openedName: string;
			guessed: ReadFile[];
			skipped: SkippedFile[];
			/** Lists what the aui files opened with them say wrong, the one the options editor holds aside: it shows its own. */
			comparedProblems: SkippedFile[];
			/** Names the aui file opened with them whose text the options editor holds. */
			auiName?: string;
			/** Names the aui files the comparison's rules come from, and counts them. */
			rules?: RulesFrom;
			comparison?: Compared;
			/** Lists the files compared that are tokens. */
			tokens?: Together['tokens'];
			aboutOpened?: string;
	  }
);

/**
 * Decides what files opened or dropped together show: one file as itself, several as one document to
 * compare (see combineFiles). Aui files apply to the data rather than being data; a schema
 * describes the data dropped with it, and is data to look at alone. `folder` names them when they
 * are a folder's (its songs, played together); `folderAui` holds the `aui.json` in their folders. `inOrder` compares them in the order given, not by their names. Where none reads, what shows stays.
 */
export function filesToShow(
	opened: ReadFile[],
	unreadable: SkippedFile[] = [],
	folder?: string,
	folderAui: FolderAui[] = [],
	{ inOrder }: Pick<TogetherOptions, 'inOrder'> = {}
): FilesShown {
	const read = namedByFolder(opened);
	const misnamed = read.filter((f) => f.misnamed).map((f) => f.name);
	if (read.length === 0) return { misnamed, skipped: unreadable };
	// Each file's text is read only when asked for: one read from its bytes writes it as JSON then.
	const all = read.map((f) => ({
		name: f.name,
		path: f.path,
		key: f.key,
		auiOptions: f.auiOptions,
		...(f.leftOut && { notShown: f.leftOut }),
		fromBytes: !!f.value,
		get text() {
			return f.decoded.text;
		}
	}));
	const files = dataFilesAmong(all);
	if (files.length === 0)
		return { misnamed, skipped: unreadable.length ? unreadable : undefined };
	const besideOne = (kind: 'schema' | 'css') =>
		files.length === 1
			? all.find((f) => f.name === sidecarNames(files[0].name)[kind])?.text
			: undefined;
	const schema = besideOne('schema');
	const css = besideOne('css');
	// One file read from its bytes shows its document as it is: no text for the editor, which a
	// document made from files doesn't show, and none parsed back (combineFiles would do both).
	const lone = files.length === 1 && read.find((f) => f.name === files[0].name);
	if (lone && lone.value) {
		const loneAui = aloneAuiFile(all, lone.name);
		return {
			misnamed,
			...(loneAui && { auiName: loneAui.name }),
			content: {
				text: '',
				auiText: loneAui?.text,
				...(folderAui.length && { folderAui }),
				schema,
				...(css !== undefined && { css })
			},
			opened: read,
			openedFolder: folder,
			openedName: folder ?? fileStem(lone.name),
			guessed: [],
			skipped: unreadable,
			comparedProblems: [],
			aboutOpened: ''
		};
	}
	// One empty file opens as itself, which says so; several make nothing to show, or a comparison of nothing.
	if (files.length > 1 && files.every((f) => !f.text.trim()))
		return {
			misnamed,
			skipped: [
				...unreadable,
				...files.map(({ name }) => ({ name, error: t('files.empty') }))
			]
		};
	const isOption = optionsAmong(all.map((f) => f.name));
	const inputs = [...files, ...all.filter((f) => isOption(f.name))];
	const c = openTogether(inputs, { inOrder });
	const skipped = [...unreadable, ...c.skipped];
	const oneEmpty = files.length === 1 && files[0].text === '';
	if (!c.text && !oneEmpty) return { misnamed, skipped };
	const compared = c.sources.length > 1;
	return {
		misnamed,
		content: {
			text: c.text,
			auiText: c.auiText,
			...(folderAui.length && { folderAui }),
			...(c.layers.compared && { compared: c.layers.compared }),
			...(c.layers.parts && { parts: c.layers.parts }),
			...(c.layers.stated && { stated: c.layers.stated }),
			schema,
			...(css !== undefined && { css })
		},
		opened: read,
		openedFolder: folder,
		openedName: folder ?? namesTogether(namesApart(files).map(fileStem)),
		guessed: read.filter((f) => uncertain(f.decoded)),
		skipped,
		comparedProblems: [
			...c.problems.filter((p) => p.name !== c.auiName),
			// Of files compared, the schema and CSS of one say nothing of the whole.
			...(files.length > 1
				? all
						.filter((f) => !isOption(f.name) && !files.includes(f))
						.map(({ name }) => ({ name, error: t('app.besideOneOnly') }))
				: [])
		],
		...(c.auiName && { auiName: c.auiName }),
		...(c.rules && { rules: c.rules }),
		comparison: compared
			? {
					files: read,
					text: c.text,
					auiText: c.auiText ?? '',
					sources: c.sources,
					inputs,
					unread: c.skipped
				}
			: undefined,
		tokens: c.tokens,
		aboutOpened: read.some((f) => f.value) ? c.text : undefined
	};
}
