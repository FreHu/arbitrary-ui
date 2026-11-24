import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
import {
	labelsFor,
	parseAllLanguages,
	parseLabels,
	sharedLabels
} from '@arbitrary-ui/core/infer/hints';
import { FOLDER_LABELS } from '@arbitrary-ui/core/input/sidecar';
import {
	arrayOf,
	isString,
	loadJson,
	recordOf,
	save
} from '@arbitrary-ui/core/input/storage';
import type { Sidecar } from '#web/workspace/workspace.svelte.ts';

const STORE = {
	labels: 'arbitrary-ui:labels',
	ownLabels: 'arbitrary-ui:own-labels',
	folderLabels: 'arbitrary-ui:folder-labels',
	folderLabelNames: 'arbitrary-ui:folder-label-names'
};

/**
 * Picks the labels file to edit among `languages`: the one in `language`, regional or not, else a new
 * one for the language without its region. Another language's file only fills in for display.
 */
export function editedLanguage(
	language: string,
	languages: readonly string[]
): string {
	const base = language.split('-')[0];
	return (
		languages.find((k) =>
			[language, base].some((l) => l.toLowerCase() === k.toLowerCase())
		) ?? base.toLowerCase()
	);
}

/** Lists the labels files that came with a document (see Loaded). */
export interface LabelsContent {
	labels?: Record<string, string>;
	ownLabels?: string;
	folderLabels?: string[];
	folderLabelNames?: string[];
}

/**
 * Holds the labels files beside what's open, which one the Labels tab edits, and what they word in the
 * reader's language. Keeps them for the next visit; an edit that parses also goes to `saveBeside`.
 */
export class LabelsFiles {
	#language: () => string;
	#fieldNames: () => Iterable<string>;

	/** Holds the labels files beside what's open, by language (see labelsFor). */
	byLanguage = $state<Record<string, string>>(
		loadJson(STORE.labels, recordOf(isString), {})
	);
	/** Holds its own labels file in every language, when it has one. */
	ownText = $state<string | undefined>(
		loadJson<string | undefined>(STORE.ownLabels, isString, undefined)
	);
	/** Holds the `labels.json` of its folder and those above it, nearest first. */
	folderTexts = $state.raw<string[]>(
		loadJson(STORE.folderLabels, arrayOf(isString), [])
	);
	/** Says where each of those sits (`01-tables/labels.json`), in the same order. */
	folderNames = $state.raw<string[]>(
		loadJson(STORE.folderLabelNames, arrayOf(isString), [])
	);

	/** The Labels tab edits the data's own file in every language, when it has one. */
	editsOwn = $derived(this.ownText !== undefined);
	/** Names the language of the file the Labels tab edits, when it isn't the data's own (editedLanguage). */
	lang = $derived.by(() =>
		editedLanguage(this.#language(), Object.keys(this.byLanguage))
	);
	/** Holds the text of the file the Labels tab edits. */
	text = $derived(
		this.editsOwn ? (this.ownText ?? '') : (this.byLanguage[this.lang] ?? '')
	);
	/** Names the file the Labels tab edits. */
	sidecar = $derived<Sidecar>(
		this.editsOwn ? 'ownLabels' : `labels:${this.lang}`
	);
	/** Parses that file: its errors show under the preview. */
	edited = $derived(
		this.editsOwn
			? parseAllLanguages(this.text)
			: { ...parseLabels(this.text), lang: this.lang }
	);
	/** Holds what the data's own labels files word, in the reader's language: the Labels tab edits these. */
	own = $derived.by(() =>
		labelsFor(
			{ byLanguage: this.byLanguage, own: this.ownText },
			this.#language()
		)
	);
	/** Lists the fields the folders' shared labels.json word, and which file: shown read only beside them. */
	shared = $derived.by(() =>
		sharedLabels(
			this.folderTexts.map((text, i) => ({
				name: this.folderNames[i] ?? FOLDER_LABELS,
				text
			})),
			this.#language(),
			this.#fieldNames(),
			this.own
		)
	);

	/** Starts keeping the files; call while a component starts, as it sets up effects. */
	constructor(
		language: () => string,
		fieldNames: () => Iterable<string>,
		saveBeside: (sidecar: Sidecar, text: string) => void
	) {
		this.#language = language;
		this.#fieldNames = fieldNames;
		debounced(
			() => this.text,
			200,
			(src) => {
				save(STORE.labels, JSON.stringify(this.byLanguage));
				save(STORE.ownLabels, JSON.stringify(this.ownText ?? null));
				// Beside an open file only once they parse: half-typed JSON there would break its reader.
				if (!this.edited.invalid) saveBeside(this.sidecar, src);
			}
		);
		$effect(() => save(STORE.folderLabels, JSON.stringify(this.folderTexts)));
		$effect(() =>
			save(STORE.folderLabelNames, JSON.stringify(this.folderNames))
		);
	}

	/** Puts a document's labels files in whole: what isn't in `c` is empty, not left from before. */
	show(c: LabelsContent) {
		this.byLanguage = c.labels ?? {};
		this.ownText = c.ownLabels;
		this.folderTexts = c.folderLabels ?? [];
		this.folderNames = c.folderLabelNames ?? [];
	}

	/** Writes the Labels tab's text into the file it edits. */
	edit(text: string) {
		if (this.editsOwn) this.ownText = text;
		else this.byLanguage = { ...this.byLanguage, [this.lang]: text };
	}
}
