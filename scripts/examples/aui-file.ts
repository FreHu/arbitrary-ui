// Builds an example's aui file from its options and its fields' wording by language, as the generator
// writes them: a label or value's text in each language under `label` and `values`.

/** Holds one field's wording in one language: its label, or `{ label, values }`. */
type Words = string | { label?: string; values?: Record<string, string> };
/** Holds each field's wording by language: `{ status: { en: "Status", cs: { label: "Stav", values: {…} } } }`. */
export type WordsByLanguage = Record<string, Record<string, Words>>;

type Wording = string | Record<string, string>;
type Entry = Record<string, unknown> & {
	label?: Wording;
	values?: Record<string, Wording>;
};

/** Puts `text` in a wording under `lang`; a text for every language already there stays as `*` until settled. */
function withCulture(w: Wording | undefined, lang: string, text: string) {
	const cultures: Record<string, string> =
		typeof w === 'string' ? { '*': w } : { ...w };
	cultures[lang] = text;
	return cultures;
}

/**
 * Settles a wording: a text the options gave every language becomes the English one where the wording
 * by language has none, and goes where it has (English is where every other reader fell back).
 */
function settled(w: Wording): Wording {
	if (typeof w === 'string') return w;
	const { '*': every, ...rest } = w;
	if (every === undefined) return rest;
	if (!Object.keys(rest).length) return every;
	return rest.en === undefined ? { en: every, ...rest } : rest;
}

/** Merges options and wording by language into one aui file: the wording over the options' own labels. */
export function auiFile(
	options: Record<string, unknown> = {},
	words: WordsByLanguage = {}
): Record<string, Entry> {
	const out = structuredClone(options) as Record<string, Entry>;
	for (const [field, byLang] of Object.entries(words))
		for (const [lang, w] of Object.entries(byLang)) {
			const entry = (out[field] ??= {});
			const { label, values } = typeof w === 'string' ? { label: w } : w;
			if (label !== undefined)
				entry.label = withCulture(entry.label, lang, label);
			for (const [v, text] of Object.entries(values ?? {})) {
				entry.values ??= {};
				entry.values[v] = withCulture(entry.values[v], lang, text);
			}
		}
	for (const entry of Object.values(out)) {
		if (entry.label !== undefined) entry.label = settled(entry.label);
		if (entry.values)
			entry.values = Object.fromEntries(
				Object.entries(entry.values).map(([v, w]) => [v, settled(w)])
			);
	}
	return out;
}
