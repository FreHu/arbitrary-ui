// Reads an Android resource file's texts by their names (`res/values/strings.xml`): the generic XML reader
// gives a list of `string` elements, and loses where markup sits inside a text.
import { isLocale, UNNAMED_SOURCE } from '../shape';
import { pathPattern, type AuiFile, type Path } from '../aui';
import { joinedKey } from '../plural-forms';
import { setOwn } from '../record';
import { parseTree, type Element } from './xml';

/** Holds a resource file's texts. */
export interface AndroidStrings {
	/** Holds the texts by kind, as Android names them (`R.string.title`), then name: a plural's by quantity, an array's by place. */
	texts: Record<string, Record<string, unknown>>;
	/** Holds where each text and each name sits in the XML document, by its path in `texts` (joinedKey). */
	places: ReadonlyMap<string, Path>;
	/** Lists the resources that are no texts, as Android names them: `bool.rtl`, `dimen.gap`. */
	others: string[];
	/** Lists the paths of names no other language needs: not translatable, or a reference to another text. */
	optional: ReadonlySet<string>;
	/** Holds the comments above the texts, as descriptions. */
	comments: AuiFile;
}

/** Lists the elements that hold texts. */
const KINDS = new Set(['string', 'plurals', 'string-array']);
/** Lists the elements that say something about the ones around them, and define nothing. */
const NO_RESOURCE = new Set(['eat-comment', 'skip']);

const ATTRIBUTE = String.raw`\s+[^\s=<>]+\s*=\s*(?:"[^"]*"|'[^']*')`;
/** Matches what an XML text holds beside its characters: CDATA, a comment, a tag with a prefix (`<xliff:g id="n">`), an entity. */
const MARKUP = new RegExp(
	String.raw`<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|</?[\w.-]+:[\w.-]+(?:${ATTRIBUTE})*\s*/?>|&(?:#x([\da-f]+)|#(\d+)|(lt|gt|amp|quot|apos));`,
	'gi'
);
const ENTITIES: Record<string, string> = {
	lt: '<',
	gt: '>',
	amp: '&',
	quot: '"',
	apos: "'"
};

/** Gives a character by its number, or `written` where there is none. */
function characterOf(code: number, written: string): string {
	try {
		return String.fromCodePoint(code);
	} catch {
		return written;
	}
}

/** Matches an escape, a quote, or blanks: what Android reads otherwise than as written. */
const ESCAPED = /\\u([\da-f]{4})|\\([\s\S])|(")|([ \t\r\n]+)/gi;
const ESCAPES: Record<string, string> = { n: '\n', t: '\t' };

/** Writes CDATA's quotes and blanks as escapes: Android keeps them, and reads its other escapes. */
const keptAsWritten = (cdata: string) =>
	cdata.replace(/\\[\s\S]|["\s]/g, (c) =>
		c.length > 1 ? c : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
	);

/**
 * Reads an element's text as Android shows it: markup inside it (`<b>`) stays, what marks a part for
 * translators goes; a run of blanks is one space unless quoted, and `\'` is an apostrophe.
 */
function shownText(el: Element, text: string): string {
	if (el.tagEnd === el.end) return '';
	const inner = text
		.slice(el.tagEnd, text.lastIndexOf('</', el.end - 1))
		.replace(
			MARKUP,
			(
				written: string,
				cdata?: string,
				hex?: string,
				decimal?: string,
				name?: string
			) => {
				if (cdata !== undefined) return keptAsWritten(cdata);
				if (hex) return characterOf(parseInt(hex, 16), written);
				if (decimal) return characterOf(Number(decimal), written);
				return name ? ENTITIES[name.toLowerCase()] : '';
			}
		)
		.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
	let quoted = false;
	return inner.replace(
		ESCAPED,
		(
			written: string,
			hex?: string,
			escaped?: string,
			quote?: string,
			blanks?: string
		) => {
			if (hex) return String.fromCharCode(parseInt(hex, 16));
			if (escaped) return ESCAPES[escaped] ?? escaped;
			if (blanks) return quoted ? written : ' ';
			if (quote) quoted = !quoted;
			return '';
		}
	);
}

const attributeOf = (el: Element, name: string) =>
	el.attributes.find(([n]) => n === name)?.[1];

/** Tells whether an element says that no other language needs its text, as Android's lint reads it. */
const isUntranslated = (el: Element) =>
	attributeOf(el, 'translatable') === 'false'
	|| /\bMissingTranslation\b/.test(attributeOf(el, 'tools:ignore') ?? '');

/** Matches a text that is only a reference to another one: `@string/ok`. */
const REFERENCE = /^@(?:\w+:)?\w+\/[\w.]+$/;

/** Remembers the file read last: an Alt+click asks for its places again. */
let last: { text: string; read: AndroidStrings | undefined } | undefined;

/** Reads a resource file's texts; undefined for XML that isn't one. Throws on text that isn't well-formed. */
export function androidStrings(text: string): AndroidStrings | undefined {
	if (last?.text !== text) last = { text, read: readStrings(text) };
	return last.read;
}

function readStrings(text: string): AndroidStrings | undefined {
	const root = parseTree(text);
	if (root.name !== 'resources') return undefined;
	const texts: AndroidStrings['texts'] = {};
	const places = new Map<string, Path>();
	const optional = new Set<string>();
	const others: string[] = [];
	const comments: AuiFile = {};
	const seen = new Map<string, number>();
	const allUntranslated = isUntranslated(root);
	for (const el of root.children) {
		const place = seen.get(el.name) ?? 0;
		seen.set(el.name, place + 1);
		const own = attributeOf(el, 'name');
		if (!KINDS.has(el.name) || own === undefined) {
			if (!NO_RESOURCE.has(el.name))
				others.push(
					[attributeOf(el, 'type') ?? el.name, own].filter(Boolean).join('.')
				);
			continue;
		}
		// One text per kind of device (`product="tablet"`) shares its name with the others.
		const product = attributeOf(el, 'product');
		const name =
			product === undefined || product === 'default'
				? own
				: `${own} (${product})`;
		const at: Path = ['resources', el.name, place];
		places.set(joinedKey([el.name, name]), at);
		const items = el.children.filter((c) => c.name === 'item');
		const parts = items.map((item, i) => {
			const key =
				el.name === 'plurals'
					? (attributeOf(item, 'quantity') ?? String(i))
					: String(i);
			places.set(joinedKey([el.name, name, key]), [...at, 'item', i]);
			return [key, shownText(item, text)] as const;
		});
		const value = el.name === 'string' ? shownText(el, text) : {};
		if (typeof value !== 'string')
			for (const [key, part] of parts) setOwn(value, key, part);
		if (!Object.hasOwn(texts, el.name)) texts[el.name] = {};
		setOwn(texts[el.name], name, value);
		const all = typeof value === 'string' ? [value] : parts.map(([, p]) => p);
		if (
			allUntranslated
			|| isUntranslated(el)
			|| all.every((t) => REFERENCE.test(t))
		)
			optional.add(joinedKey([el.name, name]));
		if (el.comments.length)
			comments[pathPattern([el.name, name])] = {
				description: el.comments.join('\n')
			};
	}
	return { texts, places, others, optional, comments };
}

/**
 * Finds the language an Android resource folder is for: `cs` for `values-cs`, `pt-BR` for `values-pt-rBR`,
 * `sr-Latn` for `values-b+sr+Latn`, and `values` for the folder without one. Undefined for a folder for
 * anything else: `values-night`, `values-v21`, `values-cs-land`, `values-car` (a car's screen, though
 * `car` is Carib too).
 */
export function androidLanguage(folder: string): string | undefined {
	if (folder === UNNAMED_SOURCE) return UNNAMED_SOURCE;
	const qualifier = /^values-(.+)$/.exec(folder)?.[1];
	if (qualifier === undefined || qualifier === 'car') return undefined;
	const [, tag, language, region] =
		/^(?:b\+(.+)|([a-z]{2,3})(?:-r([a-z]{2}))?)$/i.exec(qualifier) ?? [];
	const named =
		tag?.replaceAll('+', '-') ?? [language, region].filter(Boolean).join('-');
	return isLocale(named) ? named : undefined;
}
