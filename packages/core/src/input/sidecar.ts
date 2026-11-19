// Hints, CSS and labels live beside their data, by name: `orders.json` → `orders.hints.json`,
// `orders.css`, `orders.cs.labels.json`. The examples, the web app's folders and the VS Code
// extension share this.
import { LANGUAGE_TAG, localPath } from '../infer/guards';
import { fileTypeOf } from '../plugins';

const HINTS = /\.hints\.json$/i;

/** Kinds of data the app reads itself; plugins add theirs (fileTypeOf). */
const DATA =
	/\.(?:jsonc?|ya?ml|csv|tsv|log|jsonl|ndjson|md|markdown|xml|rss|atom)$/i;
/** One language's wording for some data: `orders.cs.labels.json`, `orders.pt-BR.labels.json`. */
const LABELS = new RegExp(String.raw`\.(${LANGUAGE_TAG})\.labels\.json$`, 'i');
/** Any labels file: one language's, a data file's own in every language (`orders.labels.json`), a folder's. */
const ANY_LABELS = /(?:^|\.)labels\.json$/i;

/** A folder's labels: every data file in it and below it, keyed by field name, every language in it. */
export const FOLDER_LABELS = 'labels.json';

/** Files a folder lists but the app can't show: archives, programs, fonts, office documents, databases, videos. */
const BINARY =
	/\.(?:pdf|zip|gz|tgz|bz2|xz|7z|rar|tar|zst|exe|dll|so|dylib|bin|msi|dmg|iso|img|apk|ipa|deb|rpm|class|jar|war|pyc|o|a|lib|obj|wasm|node|woff2?|ttf|otf|eot|docx?|xlsx?|pptx?|odt|ods|odp|psd|ai|sketch|fig|xcf|blend|fbx|glb|db|sqlite3?|mdb|pak|mkv|mp4|m4v|mov|avi|wmv|flv|mpg|3gp|ogv)$/i;

/** A file the app can't show (an archive, a program, a font…): listed in a folder, not opened. */
export const isBinaryFile = (name: string) =>
	BINARY.test(name) && !fileTypeOf(name);

/** A data file (JSON, YAML, CSV, XML, a log, markdown…), not some data's hints or labels. */
export const isDataFile = (name: string) =>
	(DATA.test(name) || !!fileTypeOf(name))
	&& !HINTS.test(name)
	&& !ANY_LABELS.test(name)
	&& !UI_CATALOG.test(name);

export const isLabelsFile = (name: string) => ANY_LABELS.test(name);

/** A hints file: beside one data file its own, among files opened together the comparison's. */
export const isHintsFile = (name: string) => HINTS.test(name);

/**
 * The language of a labels file beside `dataName`, if `name` is one. Not when it's the data's own
 * file in every language: `report.en.labels.json` is `report.en.json`'s.
 */
export function labelsLanguage(
	dataName: string,
	name: string
): string | undefined {
	const m = LABELS.exec(name);
	return m && name.slice(0, m.index) === dataStem(dataName) ? m[1] : undefined;
}

/** Whether `name` is `dataName`'s own labels file in every language: `orders.labels.json`. */
export const isOwnLabels = (dataName: string, name: string) =>
	name.toLowerCase() === sidecarNames(dataName).ownLabels.toLowerCase();

/**
 * Where a data file's folder labels can be, nearest first, by path from the opened folder:
 * `2026/q3/orders.json` → `2026/q3/labels.json`, `2026/labels.json`, `labels.json`. Never above it.
 */
export function folderLabelsPaths(dataPath: string): string[] {
	const dirs = dataPath.split('/').slice(0, -1);
	return dirs
		.map((_, i) => [...dirs.slice(0, dirs.length - i), FOLDER_LABELS].join('/'))
		.concat(FOLDER_LABELS);
}

/** The file that joins a data file's document, by its type: `song.lrc` for `song.mp3`. */
export function companionName(name: string): string | undefined {
	const companion = fileTypeOf(name)?.companion;
	return companion && dataStem(name) + companion.extension;
}

/** `orders.json` → `orders`. */
export function dataStem(name: string): string {
	if (DATA.test(name)) return name.replace(DATA, '');
	const ext = fileTypeOf(name)?.extensions.find((e) =>
		name.toLowerCase().endsWith(e)
	);
	return ext ? name.slice(0, -ext.length) : name;
}

/** The UI in another language: `de.ui.yaml`, `pt-BR.ui.json`. */
const UI_CATALOG = new RegExp(
	String.raw`^(${LANGUAGE_TAG})\.ui\.(?:json|ya?ml)$`,
	'i'
);

/** The language of a UI catalog file, if `name` is one. */
export const catalogLanguage = (name: string) => UI_CATALOG.exec(name)?.[1];

export const THEME_SUFFIX = /\.theme\.css$/i;

/** A theme of the reader's own: `name.theme.css`. */
export const isThemeFile = (name: string) => THEME_SUFFIX.test(name);

/** The names of a data file's hints, CSS and labels files. */
export function sidecarNames(dataName: string): {
	hints: string;
	css: string;
	schema: string;
	labels: (lang: string) => string;
	/** Its own labels in every language. */
	ownLabels: string;
} {
	const stem = dataStem(dataName);
	return {
		hints: `${stem}.hints.json`,
		css: `${stem}.css`,
		schema: `${stem}.schema.json`,
		labels: (lang) => `${stem}.${lang}.labels.json`,
		ownLabels: `${stem}.labels.json`
	};
}

/**
 * Whether `name` is the schema of another file among `names` (`orders.schema.json` beside
 * `orders.json`): opened together, it describes that one instead of being data itself.
 */
export const isSchemaOfAnother = (name: string, names: readonly string[]) =>
	names.some((d) => sidecarNames(d).schema === name);

/**
 * Where the data's own `"$schema"` points, when it's a file beside it or below: `orders.schema.json`,
 * `./schemas/orders.json`. A URL, or a path out of the folder, is left alone: the page fetches nothing.
 */
export function localSchemaPath(text: string): string | undefined {
	const m = /"\$schema"\s*:\s*"([^"]+)"/.exec(text.slice(0, 4096));
	return m ? localPath(m[1]) : undefined;
}
