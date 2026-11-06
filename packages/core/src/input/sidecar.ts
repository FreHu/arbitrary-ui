// Hints, CSS and labels live beside their data, by name: `orders.json` → `orders.hints.json`,
// `orders.css`, `orders.cs.labels.json`. The examples, the web app's folders and the VS Code
// extension share this.
import { localPath } from '../infer/guards';

const HINTS = /\.hints\.json$/i;

// Sound files too: one opens as the sound, drawn (see readFile). Lyrics (`.lrc`) open on their own
// or join the sound of the same name.
const DATA =
	/\.(?:jsonc?|ya?ml|csv|tsv|log|jsonl|ndjson|md|markdown|lrc|mp3|ogg|oga|opus|wav|m4a|aac|flac|weba|webm)$/i;
/** One language's wording for some data: `orders.cs.labels.json`, `orders.pt-BR.labels.json`. */
const LABELS = /\.([a-z]{2,3}(?:-[a-z0-9]{2,8})*)\.labels\.json$/i;

/** A data file (JSON, YAML, CSV, a log, markdown…), not some data's hints or labels. */
export const isDataFile = (name: string) =>
	DATA.test(name)
	&& !HINTS.test(name)
	&& !LABELS.test(name)
	&& !UI_CATALOG.test(name);

export const isLabelsFile = (name: string) => LABELS.test(name);

/** The language of a labels file beside `dataName`, if `name` is one. */
export function labelsLanguage(
	dataName: string,
	name: string
): string | undefined {
	const m = LABELS.exec(name);
	return m && name.slice(0, m.index) === dataStem(dataName) ? m[1] : undefined;
}

/** `orders.json` → `orders`. */
export const dataStem = (name: string) => name.replace(DATA, '');

/** The UI in another language: `de.ui.yaml`, `pt-BR.ui.json`. */
const UI_CATALOG = /^([a-z]{2,3}(?:-[a-z0-9]{2,8})*)\.ui\.(?:json|ya?ml)$/i;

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
} {
	const stem = dataStem(dataName);
	return {
		hints: `${stem}.hints.json`,
		css: `${stem}.css`,
		schema: `${stem}.schema.json`,
		labels: (lang) => `${stem}.${lang}.labels.json`
	};
}

/**
 * Where the data's own `"$schema"` points, when it's a file beside it or below: `orders.schema.json`,
 * `./schemas/orders.json`. A URL, or a path out of the folder, is left alone: the page fetches nothing.
 */
export function localSchemaPath(text: string): string | undefined {
	const m = /"\$schema"\s*:\s*"([^"]+)"/.exec(text.slice(0, 4096));
	return m ? localPath(m[1]) : undefined;
}
