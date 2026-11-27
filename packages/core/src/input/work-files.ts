import type { AuiOptions } from '../infer/aui';
import { isPlainObject } from '../infer/guards';
import { parseJson, stringify } from '../infer/json';
import { maskValue } from '../infer/mask';
import { dataStem, FOLDER_LABELS, sidecarNames } from './sidecar';
import { extensionStart } from './file-name';
import type { ZipFile } from './zip';

/** Holds a document as the app holds it: the data's text and what lies beside it. */
export interface WorkDoc {
	/** Holds the data file's name, `orders.csv`. */
	name: string;
	text: string;
	/** Holds the data as read, for masking. */
	value: unknown;
	/** Holds the options that apply, the schema's included: they say what is masked. */
	auiOptions: AuiOptions;
	/** Holds the Hints, CSS and schema tabs' text, as written. */
	auiText: string;
	css: string;
	schema: string;
	/** Holds the files the schema's `$ref`s reach, by path from the data's folder. */
	schemaFiles: Record<string, string>;
	/** Holds the labels files' text, by language. */
	labels: Record<string, string>;
	/** Holds its own labels file in every language. */
	ownLabels?: string;
	/** Holds the folders' `labels.json`, nearest first: handed over as one. */
	folderLabels?: string[];
}

/** Merges folders' labels into one `labels.json`: for each field and language, the nearest folder's. */
function oneFolderLabels(texts: string[]): string {
	if (texts.length < 2) return texts[0] ?? '';
	const out: Record<string, Record<string, unknown>> = {};
	for (const text of [...texts].reverse()) {
		let raw: unknown;
		try {
			raw = parseJson(text);
		} catch {
			continue;
		}
		if (!isPlainObject(raw)) continue;
		for (const [field, byLang] of Object.entries(raw))
			if (isPlainObject(byLang)) out[field] = { ...out[field], ...byLang };
	}
	return `${stringify(out, '\t')}\n`;
}

/**
 * Builds the files to hand over for someone to keep working on: the data and its options, CSS, labels
 * and schema, under the names the app finds them by. Data a `mask` option covers goes masked,
 * as JSON (a CSV or YAML file can't be masked as itself); otherwise as written.
 */
export function workFiles(doc: WorkDoc): ZipFile[] {
	const masked = maskValue(doc.value, doc.auiOptions);
	const name = masked === doc.value ? doc.name : `${dataStem(doc.name)}.json`;
	const side = sidecarNames(name);
	const files: ZipFile[] = [
		{
			name,
			data: masked === doc.value ? doc.text : `${stringify(masked, 2)}\n`
		},
		{ name: side.hints, data: doc.auiText },
		{ name: side.css, data: doc.css },
		{ name: side.schema, data: doc.schema },
		...Object.entries(doc.labels).map(([lang, data]) => ({
			name: side.labels(lang),
			data
		})),
		{ name: side.ownLabels, data: doc.ownLabels ?? '' },
		{ name: FOLDER_LABELS, data: oneFolderLabels(doc.folderLabels ?? []) },
		...Object.entries(doc.schemaFiles).map(([path, data]) => ({
			name: path,
			data
		}))
	];
	const seen = new Set<string>();
	return files.filter(
		(f) =>
			(typeof f.data !== 'string' || f.data.trim())
			&& !seen.has(f.name)
			&& seen.add(f.name)
	);
}

/** Holds several files opened as one comparison: the files, and the text and options combining them made. */
export interface Comparison {
	/** Holds every file opened together, sidecars included, as read. */
	files: ZipFile[];
	text: string;
	auiOptions: string;
}

/**
 * Builds what to hand over of a comparison: the files compared, each with the sidecars opened beside
 * it, for someone to open together again. Once the data, options or CSS were changed, or a `mask`
 * hides something, the files no longer say what is shown: then the combined document, as
 * {@link workFiles} writes it.
 */
export function comparisonFiles(c: Comparison, doc: WorkDoc): ZipFile[] {
	const asOpened =
		doc.text === c.text
		&& doc.auiText === c.auiOptions
		&& !doc.css.trim()
		&& maskValue(doc.value, doc.auiOptions) === doc.value;
	if (!asOpened) return workFiles(doc);
	// Two files of one name from different folders: the second becomes `name (2).json`.
	const seen = new Map<string, number>();
	return c.files.map((f) => {
		const n = (seen.get(f.name) ?? 0) + 1;
		seen.set(f.name, n);
		if (n === 1) return f;
		const at = extensionStart(f.name);
		return { ...f, name: `${f.name.slice(0, at)} (${n})${f.name.slice(at)}` };
	});
}
