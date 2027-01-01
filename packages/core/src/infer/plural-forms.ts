// Knows the plural forms translation files give keys of their own, and which of them a language has:
// Czech has `few`, English doesn't, so English lacks no text there.
import type { ColumnKey, Row, RowKey } from './shape';

/**
 * Matches a key of one plural form: `items_other` (i18next), or `other` under `items` (Rails, Android).
 * `items_plural` is i18next's older form, beside `items` for one.
 */
const PLURAL_FORM =
	/^(?:(.*?)_)?(?:(ordinal)_)?(zero|one|two|few|many|other|plural)$/;
const FORMS = ['zero', 'one', 'two', 'few', 'many', 'other', 'plural'];

/** Joins a key's steps into one text no other key gives. */
export const joinedKey = (segments: readonly string[]) =>
	segments.join('\u0000');

/** Gives the steps joinedKey joined. */
export const keySteps = (key: string) => key.split('\u0000');

/** Holds a key that is one form of a plural. */
export interface PluralKey {
	form: string;
	/** Lists the keys of all the plural's forms. */
	keys: string[];
	/** Holds the key a language without forms may write the text at: `items`. */
	base: string;
	ordinal: boolean;
}

/** Finds the plural form a key is of, and the keys of all its forms; undefined for any other key. */
export function pluralOf(
	segments: readonly string[],
	has: (key: string) => boolean
): PluralKey | undefined {
	const last = segments.at(-1) ?? '';
	const parent = segments.slice(0, -1);
	const at = (key: string) => joinedKey([...parent, key]);
	const [, name, ordinal, form] = PLURAL_FORM.exec(last) ?? [];
	const base = form ? name : last;
	const older = base !== undefined && has(at(`${base}_plural`));
	if (!form && !older) return undefined;
	const stem = [base, ordinal].filter((s) => s !== undefined).join('_');
	const keys = FORMS.map((f) => at(stem ? `${stem}_${f}` : f));
	return {
		form: form ?? 'one',
		keys: older ? [at(base), ...keys] : keys,
		base: base === undefined ? joinedKey(parent) : at(base),
		ordinal: ordinal !== undefined
	};
}

/** Counts far enough for every form whole numbers take: Arabic's last one starts at 100. */
const COUNTED = 200;
const formsUsed = new Map<string, ReadonlySet<string>>();

/**
 * Lists the plural forms a language takes for whole numbers; `other` for a language not known. A form for
 * fractions or millions alone (Russian `other`, Czech and French `many`) is left out: files seldom write it.
 */
function formsOf(language: string, ordinal: boolean): ReadonlySet<string> {
	const key = `${language} ${ordinal}`;
	const known = formsUsed.get(key);
	if (known) return known;
	const forms = new Set<string>();
	try {
		const tag = language.replaceAll('_', '-');
		if (Intl.PluralRules.supportedLocalesOf(tag).length) {
			const rules = new Intl.PluralRules(tag, {
				type: ordinal ? 'ordinal' : 'cardinal'
			});
			for (let n = 0; n <= COUNTED; n++) forms.add(rules.select(n));
		}
	} catch {
		// A name that is no language tag (Android's `values`) says nothing of its forms.
	}
	if (!forms.size) forms.add('other');
	if (forms.size === 2) forms.add('plural');
	formsUsed.set(key, forms);
	return forms;
}

/**
 * Finds, per row of translations compared, the languages that lack its text. A plural form a language
 * doesn't have isn't lacking, nor one it writes for no plural here: some projects do with "one" and "other" in
 * every language. A plural it lacks whole lacks `other` at least. Nor are the forms of a plural it writes as one text, or that text where it writes
 * the forms. `segments` gives a row's key as its steps.
 */
export function missingTexts(
	rows: readonly Row[],
	languages: readonly ColumnKey[],
	segments: (key: RowKey) => readonly string[] = (key) => [String(key)]
): Map<RowKey, Set<string>> {
	const byKey = new Map(rows.map((r) => [joinedKey(segments(r.key)), r]));
	const writes = (key: string, language: ColumnKey) => {
		const row = byKey.get(key);
		return !!row && Object.hasOwn(row.cells, language);
	};
	const has = (key: string) => byKey.has(key);
	const plurals = new Map<RowKey, PluralKey>();
	const written = new Map(languages.map((c) => [c, new Set(['other'])]));
	for (const r of rows) {
		const plural = pluralOf(segments(r.key), has);
		if (!plural || plural.keys.filter(has).length < 2) continue;
		plurals.set(r.key, plural);
		for (const c of languages)
			if (Object.hasOwn(r.cells, c)) written.get(c)!.add(plural.form);
	}
	return new Map(
		rows.map((r) => {
			const lacking = languages.filter((c) => !Object.hasOwn(r.cells, c));
			if (!lacking.length) return [r.key, new Set()];
			const at = segments(r.key);
			const plural = plurals.get(r.key);
			if (plural) {
				const lacks = (c: ColumnKey) => {
					if (plural.base !== joinedKey(at) && writes(plural.base, c))
						return false;
					if (plural.form === 'other' && !plural.keys.some((k) => writes(k, c)))
						return true;
					return (
						formsOf(c, plural.ordinal).has(plural.form)
						&& written.get(c)!.has(plural.form)
					);
				};
				return [r.key, new Set(lacking.filter(lacks))];
			}
			// `items` itself, where other languages write `items_one` or `one` under it.
			const forms = [
				...FORMS.map((f) => joinedKey([...at, f])),
				...FORMS.map((f) =>
					joinedKey([...at.slice(0, -1), `${at.at(-1)}_${f}`])
				)
			].filter(has);
			return [
				r.key,
				new Set(lacking.filter((c) => !forms.some((f) => writes(f, c))))
			];
		})
	);
}
