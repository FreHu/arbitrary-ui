// Options, labels and CSS live beside their data, by name: `orders.json` → `orders.aui.json`,
// `orders.css`; a folder's `aui.json` applies to every data file in that folder. The examples, the hosts and
// the export share this: a name rule written anywhere else checks against these.
import { LANGUAGE_TAG } from '../infer/guards';
import { isDataName } from '../infer/file-names';
import { fileTypeOf } from '../plugins';
import { fileStem } from './file-name';

/** Ends the name of an aui file: a data file's own (`orders.aui.json`). */
export const AUI_SUFFIX = '.aui.json';
/** Names a folder's aui file: it applies to every data file in that folder, not in its subfolders. */
export const FOLDER_AUI = 'aui.json';
/** Matches an aui file, a data file's own or a folder's, by its name or its path. */
export const AUI_FILE = /(?:^|[./\\])aui\.json$/i;

/** Matches files a folder lists but the app can't show: archives, programs, fonts, office documents, databases, videos. */
const BINARY =
	/\.(?:pdf|zip|gz|tgz|bz2|xz|7z|rar|tar|zst|exe|dll|so|dylib|bin|msi|dmg|iso|img|apk|ipa|deb|rpm|class|jar|war|pyc|o|a|lib|obj|wasm|node|woff2?|ttf|otf|eot|docx?|xlsx?|pptx?|odt|ods|odp|psd|ai|sketch|fig|xcf|blend|fbx|glb|db|sqlite3?|mdb|pak|mkv|mp4|m4v|mov|avi|wmv|flv|mpg|3gp|ogv)$/i;

/** Tells whether a file is one the app can't show (an archive, a program, a font…), listed in a folder, not opened. */
export const isBinaryFile = (name: string) =>
	BINARY.test(name) && !fileTypeOf(name);

/** Tells whether a file is a data file (JSON, YAML, TOML, CSV, XML, a log, markdown…), not some data's options. */
export const isDataFile = (name: string) =>
	(isDataName(name) || !!fileTypeOf(name))
	&& !AUI_FILE.test(name)
	&& !UI_CATALOG.test(name);

/** Tells whether a file is an aui file: a data file's own, a folder's `aui.json`, or among files opened together the comparison's. */
export const isAuiFile = (name: string) => AUI_FILE.test(name);

/**
 * Tells which of files opened together are the options of the others: the aui files. Where there is
 * nothing but aui files, none is: they are what was opened, and open as data.
 */
export function optionsAmong(
	names: readonly string[]
): (name: string) => boolean {
	const data = names.some((n) => !isAuiFile(n));
	return (name) => data && isAuiFile(name);
}

/** Turns a name picked for an aui file into one: `rules.json` and `rules` → `rules.aui.json`; an aui file's stays. */
export const asAuiName = (name: string) =>
	isAuiFile(name) ? name : name.replace(/\.json$/i, '') + AUI_SUFFIX;

/** Tells whether a file is a folder's `aui.json`, by its name or its path. */
export const isFolderAui = (name: string) =>
	/(?:^|[/\\])aui\.json$/i.test(name);

/**
 * Names where a data file's folder aui file can be, by path from the opened folder: the `aui.json` in
 * its own folder, `2026/q3/orders.json` → `2026/q3/aui.json`. Folders above it never apply.
 */
export function folderAuiPath(dataPath: string): string {
	return [...dataPath.split('/').slice(0, -1), FOLDER_AUI].join('/');
}

/** Names the file that joins a data file's document, by its type: `song.lrc` for `song.mp3`. */
export function companionName(name: string): string | undefined {
	const companion = fileTypeOf(name)?.companion;
	return companion && dataStem(name) + companion.extension;
}

/** Turns `orders.json` into `orders`. */
export function dataStem(name: string): string {
	if (isDataName(name)) return fileStem(name);
	const ext = fileTypeOf(name)?.extensions.find((e) =>
		name.toLowerCase().endsWith(e)
	);
	return ext ? name.slice(0, -ext.length) : name;
}

/** Matches the file of the UI in another language: `de.ui.yaml`, `pt-BR.ui.json`. */
const UI_CATALOG = new RegExp(
	String.raw`^(${LANGUAGE_TAG})\.ui\.(?:json|ya?ml)$`,
	'i'
);

/** Returns the language of a UI catalog file, if `name` is one. */
export const catalogLanguage = (name: string) => UI_CATALOG.exec(name)?.[1];

export const THEME_SUFFIX = /\.theme\.css$/i;

/** Tells whether a file is a theme of the reader's own: `name.theme.css`. */
export const isThemeFile = (name: string) => THEME_SUFFIX.test(name);

/** Gives the names of the files beside a data file: its aui file, CSS and schema. */
export function sidecarNames(dataName: string): {
	aui: string;
	css: string;
	schema: string;
} {
	const stem = dataStem(dataName);
	return {
		aui: `${stem}${AUI_SUFFIX}`,
		css: `${stem}.css`,
		schema: `${stem}.schema.json`
	};
}

/**
 * Finds the data file among `dataNames` whose own aui file `name` is: `orders.json` for
 * `orders.aui.json`.
 */
export const auiOwner = (name: string, dataNames: readonly string[]) =>
	dataNames.find(
		(d) => sidecarNames(d).aui.toLowerCase() === name.toLowerCase()
	);

/**
 * Tells whether aui file `name` can be a comparison's own among data files `dataNames`: it belongs to
 * none of them by name. A folder's `aui.json` never can: it applies to every file in its folder, so a
 * comparison's rules written into it would change how the folder's other files open.
 */
export const canBeComparisonAui = (
	name: string,
	dataNames: readonly string[]
) => isAuiFile(name) && !isFolderAui(name) && !auiOwner(name, dataNames);

/** Names the comparison's own aui file among files opened together (`canBeComparisonAui`). */
export function comparisonAuiName(
	names: readonly string[]
): string | undefined {
	const isOption = optionsAmong(names);
	const data = names.filter((n) => !isOption(n));
	return names.find((n) => isOption(n) && canBeComparisonAui(n, data));
}

/**
 * Names the aui file to offer for the rules of the files compared, `names`, the same whatever their order:
 * `comparison-may-june.aui.json`. One of its own keeps another comparison's from being picked by accident.
 */
export function rulesNameFor(names: readonly string[]): string {
	const stems = [...new Set(names.map(dataStem))].sort();
	const shown = stems.length > 3 ? stems.slice(0, 2) : stems;
	const more =
		stems.length > shown.length ? [`and-${stems.length - 2}-more`] : [];
	return `${['comparison', ...shown, ...more].join('-')}${AUI_SUFFIX}`;
}

/** Tells whether a file is a JSON Schema by its name: `orders.schema.json`. */
export const isSchemaName = (name: string) => /\.schema\.json$/i.test(name);

/**
 * Tells whether `name` is the schema of another file among `names` (`orders.schema.json` beside
 * `orders.json`): opened together, it describes that one instead of being data itself.
 */
export const isSchemaOfAnother = (name: string, names: readonly string[]) =>
	names.some((d) => sidecarNames(d).schema === name);

/** Tells whether `name` is the CSS of another file among `names`: `orders.css` beside `orders.json`. */
export const isCssOfAnother = (name: string, names: readonly string[]) =>
	names.some((d) => sidecarNames(d).css === name);

/**
 * Keeps the data among files opened together: not an aui file, not the schema or CSS of another among them.
 * One left is the file shown, with the rest applied to it. Aui files alone are the data (optionsAmong).
 */
export function dataFilesAmong<F extends { name: string }>(
	files: readonly F[]
): F[] {
	const names = files.map((f) => f.name);
	const isOption = optionsAmong(names);
	return files.filter(
		(f) =>
			!isOption(f.name)
			&& !isSchemaOfAnother(f.name, names)
			&& !isCssOfAnother(f.name, names)
	);
}

/** Finds the one data file among files opened together (dataFilesAmong); undefined for none or several. */
export function loneDataFile<F extends { name: string }>(
	files: readonly F[]
): F | undefined {
	const data = dataFilesAmong(files);
	return data.length === 1 ? data[0] : undefined;
}
