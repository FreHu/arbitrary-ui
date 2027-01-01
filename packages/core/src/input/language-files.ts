// Recognizes translation files opened together by what their names and folders state: `en.yml` beside
// `fr.yml`, each holding its texts under its language's key (Rails); `en/common.json` beside
// `cs/common.json` (i18next); `values/strings.xml` beside `values-cs/strings.xml` (Android). Says which language each file is, and where its texts go in the document compared.
import type { AuiFile, PartPlace } from '../infer/aui';
import {
	androidLanguage,
	androidStrings,
	type AndroidStrings
} from '../infer/formats/android-strings';
import { isPlainObject } from '../infer/guards';
import { joinedKey, keySteps } from '../infer/plural-forms';
import { isLocale } from '../infer/shape';
import { isXmlName } from '../infer/formats/xml';
import { baseName } from './file-name';
import { dataStem } from './sidecar';
import { own } from '../infer/record';

/** Holds one of the translation files: its place in the document, and the texts that go there. */
export interface LanguagePart {
	place: PartPlace;
	value: Record<string, unknown>;
	/** Holds what the file states of its texts, by their paths in `value`; unset where its reader says it. */
	comments?: AuiFile;
	/** Names what the file holds and the comparison leaves out: an Android file's resources that are no texts, and texts no other language needs. */
	leftOut?: { others: string[]; untranslated: string[] };
}

/** Holds what a file's name states: its language, and which of the language's files it is (`common`). */
interface Stated {
	language: string;
	file: string;
}

/** Writes a language as every spelling of it reads: `pt_BR` and `pt-br` are one. */
const canonical = (language: string) =>
	language.replaceAll('_', '-').toLowerCase();

/** Tells whether these name at least two languages, and nothing else. */
const areLanguages = (names: readonly string[]) =>
	names.every(isLocale) && new Set(names.map(canonical)).size > 1;

/** Finds the languages in the files' folders: the first folder that names one in every path. */
function byFolder(paths: readonly string[][]): Stated[] | undefined {
	const depth = Math.min(...paths.map((p) => p.length)) - 1;
	for (let i = 0; i < depth; i++)
		if (areLanguages(paths.map((p) => p[i])))
			return paths.map((p) => ({
				language: p[i],
				file: p.toSpliced(i, 1).join('/')
			}));
	return undefined;
}

/** Finds the languages at the end of the files' names: `en`, `devise.en`, `models/user.en`. */
function byName(paths: readonly string[][]): Stated[] | undefined {
	const names = paths.map((p) => p.at(-1)!.split('.'));
	const languages = names.map((n) => n.at(-1)!);
	if (!areLanguages(languages)) return undefined;
	return paths.map((p, i) => ({
		language: languages[i],
		file: [...p.slice(0, -1), names[i].slice(0, -1).join('.')]
			.filter(Boolean)
			.join('/')
	}));
}

/** Tells whether each language has each of its files once, and two languages share one at least. */
function compares(stated: readonly Stated[]): boolean {
	const languages = new Map<string, Set<string>>();
	for (const s of stated) {
		const having = languages.get(s.file) ?? new Set();
		const language = canonical(s.language);
		if (having.has(language)) return false;
		languages.set(s.file, having.add(language));
	}
	return [...languages.values()].some((having) => having.size > 1);
}

/** Finds the one key a file holds everything under, where it names the file's language, as Rails has it. */
function languageRoot(
	value: Record<string, unknown>,
	language: string
): string | undefined {
	const [root, ...more] = Object.keys(value);
	return root !== undefined
		&& !more.length
		&& canonical(root) === canonical(language)
		&& (isPlainObject(value[root]) || value[root] === null)
		? root
		: undefined;
}

/** Matches the name of a file whose texts no other language needs, as Android's lint has it. */
const NOT_TRANSLATED = /^donottranslate/i;

/**
 * Finds the languages of Android resource files by their folders, and reads their texts. Undefined where none
 * holds a text: colors and sizes compare as the XML they are.
 */
function androidParts(
	files: readonly { name: string; text: string }[]
): LanguagePart[] | undefined {
	if (!files.every((f) => isXmlName(f.name))) return undefined;
	const paths = files.map((f) => f.name.split('/').slice(0, -1));
	const languages = paths.map((p) => androidLanguage(p.at(-1) ?? ''));
	const named = languages.filter((l) => l !== undefined);
	const modules = new Set(paths.map((p) => p.slice(0, -1).join('/')));
	if (
		named.length < files.length
		|| new Set(named).size < 2
		|| modules.size > 1
	)
		return undefined;
	const read = files.map((f) => androidStrings(f.text));
	if (!read.every((r) => r !== undefined)) return undefined;
	if (!read.some((r) => r.places.size)) return undefined;
	const optional = new Set(
		read.flatMap((r, i) => [
			...(NOT_TRANSLATED.test(baseName(files[i].name))
				? r.places.keys()
				: r.optional)
		])
	);
	return read.map((r, i) => {
		const untranslated: string[] = [];
		const value = withoutLone(r.texts, (at) => {
			const lone =
				optional.has(at)
				&& !read.some((o, j) => named[j] !== named[i] && o.places.has(at));
			if (lone) untranslated.push(keySteps(at).join('.'));
			return lone;
		});
		return {
			place: {
				key: named[i],
				android: true,
				// A plural's or an array's own texts go with it.
				texts: [...r.places].filter(([, at]) => at.length === 3)
			},
			value,
			comments: r.comments,
			leftOut: { others: r.others, untranslated }
		};
	});
}

/** Leaves out the names `isLone` says one language alone needs, by their paths, and a kind with no other. */
const withoutLone = (
	texts: AndroidStrings['texts'],
	isLone: (at: string) => boolean
): Record<string, unknown> =>
	Object.fromEntries(
		Object.entries(texts).flatMap(([kind, named]) => {
			const kept = Object.entries(named).filter(
				([name]) => !isLone(joinedKey([kind, name]))
			);
			return kept.length ? [[kind, Object.fromEntries(kept)]] : [];
		})
	);

/**
 * Works out what files compared are in, where their names, relative to one folder, state languages.
 * `keys` holds what tells the names apart (fileKeys). Several files of one language go under it side by
 * side, by their names (`$.en.common`); Rails' and Android's share one tree, as those read them. Undefined for files that
 * aren't translations.
 */
export function languageParts(
	files: readonly { name: string; text: string; value: unknown }[],
	keys: readonly string[]
): LanguagePart[] | undefined {
	const android = files.length > 1 && androidParts(files);
	if (android) return android;
	const values = files.map((f) => f.value);
	if (files.length < 2 || !values.every(isPlainObject)) return undefined;
	const paths = files.map((f) => dataStem(f.name).split('/'));
	const stated =
		byFolder(paths)
		?? (areLanguages(keys)
			? keys.map((language) => ({ language, file: '' }))
			: byName(paths));
	if (!stated || !compares(stated)) return undefined;
	const roots = values.map((v, i) => languageRoot(v, stated[i].language));
	if (roots.every((r) => r !== undefined))
		return values.map((v, i) => ({
			place: { key: stated[i].language, root: roots[i] },
			value: (own(v, roots[i]) ?? {}) as Record<string, unknown>
		}));
	const names = new Set(stated.map((s) => s.file));
	// `en.json` beside `common.en.json`: nothing names the first one's texts apart from the other's.
	if (names.size > 1 && names.has('')) return undefined;
	return values.map((value, i) => ({
		place: {
			key: stated[i].language,
			...(names.size > 1 && { within: stated[i].file })
		},
		value
	}));
}
