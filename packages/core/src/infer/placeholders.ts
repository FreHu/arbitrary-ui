// Finds translations whose placeholders differ from the source language's: "{cout} orders" for
// "{count} orders" looks translated, and its reader gets an error or a gap.
import {
	parse,
	TYPE,
	type MessageFormatElement
} from '@formatjs/icu-messageformat-parser';
import { listOf, t } from '../i18n/language.svelte';
import { closestName } from './closest-name';
import {
	isComparedColumn,
	shapeFor,
	type ColumnKey,
	type Row,
	type RowKey
} from './shape';
import type { View } from './aui';

/** Says what is wrong with one placeholder of a translation, each written as the message writes it. */
export type PlaceholderProblem =
	/** The source has no such placeholder; `meant` is the one of the source's it is close to. */
	| { kind: 'unknown'; name: string; meant?: string }
	/** The source has it, the translation doesn't. */
	| { kind: 'missing'; name: string }
	/** Both have it, used as different things: `{n, number}` for `{n}`. */
	| { kind: 'type'; written: string; source: string }
	/** Both choose by it, among other values. */
	| { kind: 'branches'; name: string; missing: string[]; unknown: string[] }
	/** The message can't be read: `at` is the text up to where it breaks, empty where an `other` branch lacks. */
	| { kind: 'broken'; at: string };

/** Holds what is wrong with one translation, and whether the source may be the one at fault. */
export interface WrongPlaceholders {
	problems: PlaceholderProblem[];
	/** Says every other translation of the message differs from the source the same way. */
	allAlike?: true;
}

/**
 * Names how a catalog writes its placeholders: ICU messages; bare `{name}`, where an apostrophe is only
 * that; i18next's `{{name}}` and `$t(key)`; Rails' `%{name}`; Python's `%(name)s`; printf's `%s`.
 */
export type PlaceholderStyle =
	'icu' | 'braces' | 'double' | 'percent' | 'named' | 'printf';

/** Holds a message's placeholders, a tag (`<b>`) among them, each by the name it is told apart by. */
interface Message {
	found: Map<string, Found>;
	/** Lists the ones it shows whichever branch is taken. */
	always: ReadonlySet<string>;
	/** Set where the message can't be read (see PlaceholderProblem). */
	broken?: string;
}

/** Holds one placeholder: how it is written, what it is used as, and the values a select names. */
interface Found {
	shown: string;
	/** Maps each use (`plural`, `number`, or none as `''`) to how it is written. */
	uses: Map<string, string>;
	branches?: Set<string>;
}

const NAME = String.raw`[\p{L}\p{N}_$][\p{L}\p{N}_$.-]*`;
/** Matches an ICU argument with branches; "{{n, number}}" may be i18next's, so other types wait. */
const BRANCHED = new RegExp(
	String.raw`\{\s*${NAME}\s*,\s*(?:plural|select|selectordinal)\s*[,}]`,
	'u'
);
const TYPED = new RegExp(
	String.raw`\{\s*${NAME}\s*,\s*(?:number|date|time)\s*[,}]`,
	'u'
);
const BRACED = new RegExp(String.raw`\{\s*(${NAME})\s*\}`, 'gu');
const DOUBLED =
	/\{\{-?\s*([^{},]+?)\s*(?:,\s*([^{}]+?)\s*)?\}\}|\$t\(\s*([^(),]+)/g;
const PERCENTED = /%\{\s*([^{}]+?)\s*\}/g;
const NAMED = /%\((\w+)\)[sdifr]?/g;
/** Matches printf's placeholders, one by its place as C writes it (`%1$s`) or Go (`%[1]s`). */
const PRINTED =
	/%(?:(\d+)\$|\[(\d+)\])?[-+0#]*\d*(?:\.\d+)?(?:hh|ll|[hlqLzj])?([sdiufFeEgGxXoc@])|%%/g;
/** Matches a placeholder another tool formats as it fills it in: `{0:N2}`, `{name!r}`. */
const FORMATTED = /\{\s*[\w.]+\s*[:!][^{}]*\}/;
/** Matches a browser extension's placeholder: `$NAME$`. */
const DOLLARED = /\$\w+\$/;
/** Matches text vue-i18n shows as written: `{'{'}` is a brace, `{'@'}` an at sign. */
const LITERAL = /\{\s*'[^']*'\s*\}/g;
/** Matches what makes a name in angle brackets a tag: it closes. "<empty>" alone is words. */
const CLOSED = /<\/([a-z][\w-]*|\d+)\s*>|<([a-z][\w-]*|\d+)(?:\s[^<>]*)?\/>/gi;
/** Lists HTML's tags that only dress text: a language does without them, or adds its own. */
const DRESSING = new Set(
	'b big br center code del em font h1 h2 h3 h4 h5 h6 hr i ins kbd li mark ol p pre s small span strike strong sub sup tt u ul wbr'
		.split(' ')
		.map((tag) => `<${tag}>`)
);
const VOID = new Set(['<br>', '<hr>', '<wbr>']);
const TAG = /<\/?([a-z][\w-]*)(?=[\s/>])|<\/?(\d+)\s*\/?>/gi;
/** Matches a character without which a text holds no placeholder and no tag. */
const MAY_HOLD = /[{}<%]|\$t\(/;
const MAY_HAVE_STYLE = /[{}<%$]/;

const COUNTING = new Set(['plural', 'selectordinal']);

/** Tells which style one text's placeholders are in; undefined for none, `other` for one not read here. */
function styleOf(text: string): PlaceholderStyle | 'other' | undefined {
	if (BRANCHED.test(text)) return 'icu';
	if (FORMATTED.test(text) || DOLLARED.test(text)) return 'other';
	const has = (re: RegExp) => text.search(re) >= 0;
	const styles: PlaceholderStyle[] = [];
	let rest = text.replace(LITERAL, '');
	// "{{name}" is one of these with a brace lost: ICU has two only around a branch's first argument.
	if (has(DOUBLED) || text.includes('{{')) {
		styles.push('double');
		rest = rest.replace(DOUBLED, '').replace(/\{\{[^{}]*\}?/g, '');
	}
	if (has(PERCENTED)) {
		styles.push('percent');
		rest = rest.replace(PERCENTED, '');
	}
	if (has(NAMED)) {
		styles.push('named');
		rest = rest.replace(NAMED, '');
	}
	if (TYPED.test(rest)) styles.push('icu');
	else if (rest.search(BRACED) >= 0) styles.push('braces');
	for (const m of rest.matchAll(PRINTED))
		if (m[3]) {
			styles.push('printf');
			break;
		}
	return styles.length > 1 ? 'other' : styles[0];
}

/**
 * Holds the share of a catalog's messages with placeholders that must agree on a style to go by it. In
 * the catalogs of open-source projects tried, one style had 97 % or more ("100 % done" and an example
 * in braces make the rest), and three that mix styles on purpose had 48 to 63 %.
 */
const CLEAR = 0.9;

/**
 * Finds the one style a catalog's texts write placeholders in. `none` where they hold none, so only tags
 * compare; undefined where they mix styles, so nothing can be said.
 */
export function catalogStyle(
	texts: Iterable<string>
): PlaceholderStyle | 'none' | undefined {
	const counts = new Map<string, number>();
	let all = 0;
	for (const text of texts) {
		const style = MAY_HAVE_STYLE.test(text) ? styleOf(text) : undefined;
		if (!style) continue;
		all++;
		counts.set(style, (counts.get(style) ?? 0) + 1);
	}
	if (!all) return 'none';
	// A bare `{name}` is ICU too, once any message uses more of it.
	const icu = counts.get('icu');
	if (icu) {
		counts.set('icu', icu + (counts.get('braces') ?? 0));
		counts.delete('braces');
	}
	const [style, count] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a));
	return style === 'other' || count / all < CLEAR
		? undefined
		: (style as PlaceholderStyle);
}

const tagName = (tag: string) => `<${tag.toLowerCase()}>`;

/** Collects a message's placeholders, by name. */
class Finder {
	readonly found = new Map<string, Found>();
	readonly #closed: ReadonlySet<string>;

	/** Takes the whole message, whose pieces `tags` reads: a tag may close in another one. */
	constructor(message: string) {
		this.#closed = new Set(
			message.includes('<')
				? [...message.matchAll(CLOSED)].map((m) => tagName(m[1] ?? m[2]))
				: []
		);
	}

	add(name: string, use: string, shown: string, written: string) {
		let f = this.found.get(name);
		if (!f) this.found.set(name, (f = { shown, uses: new Map() }));
		if (!f.uses.has(use)) f.uses.set(use, written);
		return f;
	}

	/** Adds the tags in a piece of text, and returns their names. */
	tags(text: string): string[] {
		if (!this.#closed.size) return [];
		return [...text.matchAll(TAG)].flatMap((m) => {
			const name = tagName(m[1] ?? m[2]);
			if (!this.#closed.has(name)) return [];
			this.add(name, '', name, name);
			return [name];
		});
	}
}

const USES: Partial<Record<TYPE, string>> = {
	[TYPE.number]: 'number',
	[TYPE.date]: 'date',
	[TYPE.time]: 'time',
	[TYPE.select]: 'select',
	[TYPE.plural]: 'plural'
};

/** Adds the placeholders of a parsed message, and returns the ones shown whichever branch is taken. */
function walkIcu(
	nodes: readonly MessageFormatElement[],
	into: Finder
): Set<string> {
	const always = new Set<string>();
	for (const n of nodes) {
		if (n.type === TYPE.pound || n.type === TYPE.tag) continue;
		if (n.type === TYPE.literal) {
			for (const name of into.tags(n.value)) always.add(name);
			continue;
		}
		const ordinal = n.type === TYPE.plural && n.pluralType === 'ordinal';
		const use = ordinal ? 'selectordinal' : (USES[n.type] ?? '');
		const shown = `{${n.value}}`;
		const f = into.add(
			n.value,
			use,
			shown,
			use ? `{${n.value}, ${use}}` : shown
		);
		always.add(n.value);
		if (n.type !== TYPE.plural && n.type !== TYPE.select) continue;
		const options = Object.entries(n.options);
		if (n.type === TYPE.select) {
			f.branches ??= new Set();
			for (const [name] of options) f.branches.add(name);
		}
		const inEach = options.map(([, o]) => walkIcu(o.value, into));
		for (const name of inEach[0] ?? [])
			if (inEach.every((s) => s.has(name))) always.add(name);
	}
	return always;
}

/** Matches an ICU message of bare arguments alone, which needs no parser: most of a catalog's. */
const BARE = /^[^{}'<]*(?:\{\s*[\p{L}\p{N}_]+\s*\}[^{}'<]*)*$/u;

/** Holds how much of a message is quoted where it breaks. */
const QUOTED = 24;

/** Adds each `{name}` of a text. */
function addBraced(text: string, into: Finder) {
	for (const [, name] of text.matchAll(BRACED))
		into.add(name, '', `{${name}}`, `{${name}}`);
}

/** Reads an ICU message; one that breaks says where. */
function readIcu(text: string): Message {
	const into = new Finder(text);
	if (BARE.test(text)) {
		addBraced(text, into);
		return { found: into.found, always: new Set(into.found.keys()) };
	}
	try {
		const always = walkIcu(
			parse(text, { ignoreTag: true, shouldParseSkeletons: false }),
			into
		);
		return { found: into.found, always };
	} catch (e) {
		const { message, location } = e as Error & {
			location?: { end: { offset: number } };
		};
		const end = location?.end.offset ?? text.length;
		return {
			found: into.found,
			always: new Set(),
			broken:
				message === 'MISSING_OTHER_CLAUSE'
					? ''
					: text.slice(Math.max(0, end - QUOTED), end).trim()
						|| text.slice(0, QUOTED)
		};
	}
}

/** Finds the text around a brace left open or closed alone, once `whole` placeholders are taken out. */
function strayBrace(text: string, whole: RegExp, open: string) {
	const rest = text.replace(whole, (m) => ' '.repeat(m.length));
	const at = rest.indexOf(open);
	return at < 0 ? undefined : text.slice(at, at + QUOTED);
}

/** Reads a message's placeholders in the catalog's style. */
function readMessage(text: string, style: PlaceholderStyle | 'none'): Message {
	if (style === 'icu') return readIcu(text);
	const into = new Finder(text);
	let broken: string | undefined;
	if (style === 'braces') {
		const read = text.replace(LITERAL, '');
		addBraced(read, into);
		broken = strayBrace(read, /\{[^{}]*\}/g, '{');
	} else if (style === 'double') {
		for (const [, name, format, key] of text.matchAll(DOUBLED)) {
			const shown = key ? `$t(${key.trim()})` : `{{${name}}}`;
			into.add(
				shown,
				format ?? '',
				shown,
				format ? `{{${name}, ${format}}}` : shown
			);
		}
		broken = strayBrace(text, /\{\{[^{}]*\}\}/g, '{{');
	} else if (style === 'percent') {
		for (const [, name] of text.matchAll(PERCENTED))
			into.add(name, '', `%{${name}}`, `%{${name}}`);
		broken = strayBrace(text, PERCENTED, '%{');
	} else if (style === 'named') {
		for (const [written, name] of text.matchAll(NAMED))
			into.add(name, '', written, written);
	} else if (style === 'printf') {
		// "%s of %s" are the first and the second argument, as "%1$s of %2$s".
		let next = 1;
		for (const [written, c, go, letter] of text.matchAll(PRINTED)) {
			const place = c ?? go;
			if (!letter) continue;
			const use = 'iu'.includes(letter) ? 'd' : letter;
			into.add(place ?? String(next++), use, written, written);
		}
	}
	into.tags(text);
	return {
		found: into.found,
		always: new Set(into.found.keys()),
		...(broken !== undefined && { broken })
	};
}

/**
 * Tells whether a translation may use a placeholder as `use` where the source uses it otherwise: a
 * plural for a number shown as it is, and the number alone in a language without plurals.
 */
function sameUse(use: string, source: ReadonlySet<string>) {
	if (source.has(use)) return true;
	const plain = (u: string) => u === '' || u === 'number';
	return COUNTING.has(use)
		? [...source].some(plain)
		: plain(use) && [...source].some((u) => COUNTING.has(u));
}

/** Holds the placeholders a translation is held to: the source message's, or its plural forms' together. */
interface Expected {
	found: Map<string, Found>;
	required: ReadonlySet<string>;
	/** Names the count, which a plural's form may leave out unless it writes a plural of its own. */
	counted?: string;
	/** Tells whether a name the source lacks is the count under another name (see countNames). */
	standsForCount?: (name: string, message: Message) => boolean;
}

/** Lists what is wrong with a translation, held to the source's placeholders. */
function problemsIn(
	message: Message,
	expected: Expected,
	style: PlaceholderStyle | 'none'
) {
	const out: PlaceholderProblem[] = [];
	const lacks = new Set(
		[...expected.required].filter(
			(name) => !message.found.has(name) && !DRESSING.has(name)
		)
	);
	for (const [name, f] of message.found) {
		const source = expected.found.get(name);
		if (!source) {
			// An ICU library asks the code for every pair of tags, `<b>` too; elsewhere it is HTML.
			if (DRESSING.has(name) && (style !== 'icu' || VOID.has(name))) continue;
			if (expected.standsForCount?.(name, message)) continue;
			// Close to one that is missing, else to any: "cout" where "count" is nowhere is that one misspelled.
			const near =
				closestName(name, lacks) ?? closestName(name, expected.found.keys());
			if (near !== undefined) lacks.delete(near);
			out.push({
				kind: 'unknown',
				name: f.shown,
				...(near !== undefined && { meant: expected.found.get(near)!.shown })
			});
			continue;
		}
		const uses = new Set(source.uses.keys());
		for (const [use, written] of f.uses)
			if (!sameUse(use, uses)) {
				out.push({
					kind: 'type',
					written,
					source: source.uses.values().next().value!
				});
				break;
			}
		if (f.branches && source.branches) {
			const missing = [...source.branches].filter((b) => !f.branches!.has(b));
			const unknown = [...f.branches].filter((b) => !source.branches!.has(b));
			if (missing.length || unknown.length)
				out.push({ kind: 'branches', name: f.shown, missing, unknown });
		}
	}
	for (const name of lacks)
		out.push({ kind: 'missing', name: expected.found.get(name)!.shown });
	return out;
}

/**
 * Matches a key of one plural form: `items_other` (i18next), or `other` under `items` (Rails).
 * `items_plural` is i18next's older form, beside `items` for one.
 */
const PLURAL_FORM = /^(?:(.*)_)?(zero|one|two|few|many|other|plural)$/;
const FORMS = ['zero', 'one', 'two', 'few', 'many', 'other', 'plural'];
/** Matches the name a plural is picked by, which the forms may leave out. */
const COUNT = /^\W*(?:count|n|1)\W*$/i;
/** Lists the forms that may be words alone ("no items", "an item of theirs"). */
const NUMBERLESS = new Set(['zero', 'one', 'two']);

const joined = (segments: readonly string[]) => segments.join('\u0000');

/** Finds the plural form a key is of, and the keys of all its forms; undefined for any other key. */
function pluralOf(segments: readonly string[], has: (key: string) => boolean) {
	const last = segments.at(-1) ?? '';
	const at = (key: string) => joined([...segments.slice(0, -1), key]);
	const [, name, form] = PLURAL_FORM.exec(last) ?? [];
	const base = form ? name : last;
	const older = base !== undefined && has(at(`${base}_plural`));
	if (!form && !older) return undefined;
	const keys = FORMS.map((f) => at(base === undefined ? f : `${base}_${f}`));
	return { form: form ?? 'one', keys: older ? [at(base), ...keys] : keys };
}

/**
 * Finds the translations whose placeholders differ from those in the `source` column, by the key of
 * their row and their column. `segments` gives a row's key as its steps. Empty where the catalog
 * mixes ways of writing placeholders.
 */
export function wrongPlaceholders(
	rows: readonly Row[],
	columns: readonly ColumnKey[],
	source: ColumnKey,
	segments: (key: RowKey) => readonly string[] = (key) => [String(key)]
): Map<RowKey, Map<string, WrongPlaceholders>> {
	const out = new Map<RowKey, Map<string, WrongPlaceholders>>();
	const textOf = (row: Row, c: ColumnKey) => {
		const v = row.cells[c];
		return typeof v === 'string' && v.trim() ? v : undefined;
	};
	const style = catalogStyle(
		(function* () {
			for (const row of rows)
				for (const c of columns) {
					const text = textOf(row, c);
					if (text) yield text;
				}
		})()
	);
	if (!style) return out;

	const NONE: Message = { found: new Map(), always: new Set() };
	const read = (text: string) =>
		MAY_HOLD.test(text) ? readMessage(text, style) : NONE;

	// Where each plural form has a key of its own, a language has forms the source lacks.
	const byKey =
		style === 'icu' || style === 'none'
			? undefined
			: new Map(rows.map((row) => [joined(segments(row.key)), row]));
	const sourceAt = (key: string) => {
		const row = byKey?.get(key);
		return row && textOf(row, source);
	};
	/**
	 * Finds, once per plural, the names two languages or more use that the source lacks: "%{number}" for
	 * "%{count}", which the code hands over too, written out.
	 */
	const countNames = new Map<string, ReadonlySet<string>>();
	const countNamesOf = (keys: string[], found: ReadonlyMap<string, Found>) => {
		const known = countNames.get(keys[0]);
		if (known) return known;
		const users = new Map<string, Set<string>>();
		for (const key of keys) {
			const row = byKey!.get(key);
			for (const c of row ? columns : []) {
				const text = textOf(row!, c);
				for (const name of text ? read(text).found.keys() : [])
					if (!found.has(name))
						users.set(name, (users.get(name) ?? new Set()).add(c));
			}
		}
		const names = new Set(
			[...users].filter(([, by]) => by.size > 1).map(([name]) => name)
		);
		countNames.set(keys[0], names);
		return names;
	};

	/** Finds what the row's translations are held to; undefined where the source has no text, or a broken one. */
	const expectedFor = (row: Row, message: Message | undefined) => {
		const plural =
			byKey && pluralOf(segments(row.key), (key) => !!sourceAt(key));
		const forms = (plural?.keys ?? []).flatMap((key) => {
			const text = sourceAt(key);
			return text ? [read(text)] : [];
		});
		if (plural && forms.length > 1) {
			const found = new Map(forms.flatMap((m) => [...m.found]));
			// "One item" beside "{{count}} items": a form may leave the count out.
			const required = new Set(
				[...found.keys()].filter(
					(name) =>
						!NUMBERLESS.has(plural.form)
						&& !COUNT.test(name)
						&& forms.every((m) => m.found.has(name))
				)
			);
			const counted = [...found.keys()].find((name) => COUNT.test(name));
			const standsForCount = (name: string, m: Message) =>
				counted !== undefined
				&& !m.found.has(counted)
				&& countNamesOf(plural.keys, found).has(name);
			return { found, required, counted, standsForCount };
		}
		if (!message || message.broken !== undefined) return undefined;
		return { found: message.found, required: message.always };
	};

	for (const row of rows) {
		const texts = columns.flatMap((c) => {
			const text = textOf(row, c);
			return text === undefined ? [] : [[c, text] as const];
		});
		if (!texts.some(([, text]) => MAY_HOLD.test(text))) continue;
		const wrong = new Map<string, WrongPlaceholders>();
		const messages = texts.map(([c, text]) => [c, read(text)] as const);
		const expected = expectedFor(
			row,
			messages.find(([c]) => c === source)?.[1]
		);
		for (const [c, message] of messages) {
			let problems: PlaceholderProblem[] = [];
			if (message.broken !== undefined)
				problems = [{ kind: 'broken', at: message.broken }];
			else if (c !== source && expected) {
				problems = problemsIn(message, expected, style);
				// "{count, plural, …}" where the library reads "{{count}}" shows as it is written.
				const { counted } = expected;
				if (
					counted !== undefined
					&& !problems.length
					&& !message.found.has(counted)
					&& BRANCHED.test(String(row.cells[c]))
				)
					problems = [
						{ kind: 'missing', name: expected.found.get(counted)!.shown }
					];
			}
			if (problems.length) wrong.set(c, { problems });
		}
		if (!wrong.size) continue;
		// Two translations or more, each wrong in the same way: it may well be the source.
		const translations =
			texts.length - (messages.some(([c]) => c === source) ? 1 : 0);
		if (!wrong.has(source) && translations > 1 && wrong.size === translations) {
			const said = [...wrong.values()].map((w) => saidOf(w.problems));
			if (said.every((s) => s === said[0]))
				for (const w of wrong.values()) w.allAlike = true;
		}
		out.set(row.key, wrong);
	}
	return out;
}

/** Writes problems as a text two translations wrong in the same way share. */
const saidOf = (problems: readonly PlaceholderProblem[]) =>
	problems
		.map((p) => Object.values(p).join('\u0001'))
		.sort()
		.join('\u0000');

/** Lists what the languages of a translations comparison lack and get wrong, for the command line. */
export interface TranslationsFound {
	/** Names the language the others are held to. */
	source: string;
	languages: { language: string; missing: number; wrong: number }[];
	/** Lists the translations whose placeholders are wrong, by their key's path. */
	wrong: { key: string; language: string; problems: string[] }[];
}

/** Checks a value that shows as a comparison of translations; undefined for any other. */
export function translationsFound(
	value: unknown,
	fieldOptions?: { view?: View; sourceLanguage?: ColumnKey }
): TranslationsFound | undefined {
	const shape = shapeFor(value, undefined, fieldOptions?.view);
	if (shape.kind !== 'table' || shape.pivot !== 'missing') return undefined;
	const columns = shape.columns.filter(isComparedColumn);
	const { rows, segments } = shape;
	const source = sourceOf(rows, columns, fieldOptions?.sourceLanguage);
	if (source === undefined) return undefined;
	const found = wrongPlaceholders(
		rows,
		columns,
		source,
		(key) => segments?.get(String(key)) ?? [String(key)]
	);
	const wrong = [...found].flatMap(([key, cells]) =>
		[...cells].map(([language, w]) => ({
			key: String(key),
			language,
			problems: wrongPlaceholdersText(w, source).split('\n')
		}))
	);
	return {
		source,
		languages: columns.map((c) => ({
			language: c,
			missing: rows.filter((r) => !(c in r.cells)).length,
			wrong: wrong.filter((w) => w.language === c).length
		})),
		wrong
	};
}

/** Says a problem in the reader's words; `source` names the source language. */
function problemText(p: PlaceholderProblem, source: string): string {
	switch (p.kind) {
		case 'unknown':
			return p.meant === undefined
				? t('placeholders.unknown', { name: p.name, source })
				: t('placeholders.misspelled', {
						name: p.name,
						source,
						meant: p.meant
					});
		case 'missing':
			return t('placeholders.missing', { name: p.name, source });
		case 'type':
			return t('placeholders.type', {
				written: p.written,
				source,
				expected: p.source
			});
		case 'branches':
			return [
				p.missing.length
					&& t('placeholders.branchesMissing', {
						name: p.name,
						branches: listOf(p.missing, 'conjunction'),
						source
					}),
				p.unknown.length
					&& t('placeholders.branchesUnknown', {
						name: p.name,
						branches: listOf(p.unknown, 'conjunction'),
						source
					})
			]
				.filter(Boolean)
				.join(' ');
		case 'broken':
			return p.at
				? t('placeholders.broken', { at: p.at })
				: t('placeholders.noOther');
	}
}

/** Says what is wrong with a translation, a line per problem; `source` names the source language. */
export const wrongPlaceholdersText = (
	{ problems, allAlike }: WrongPlaceholders,
	source: string
): string =>
	[
		...problems.map((p) => problemText(p, source)),
		...(allAlike ? [t('placeholders.allAlike', { source })] : [])
	].join('\n');

/**
 * Finds the language the others are held to: the one `named`, where it is among them, else English where
 * it has nine tenths of the texts the most complete one has, else that one, the first of equals. English
 * is the source of most catalogs, though seldom their most complete language: the others keep texts it
 * dropped, and the plural forms it has no use for don't count here.
 */
export const sourceOf = (
	rows: readonly Row[],
	columns: readonly ColumnKey[],
	named: ColumnKey | undefined
): ColumnKey | undefined =>
	named !== undefined && columns.includes(named)
		? named
		: likelySource(rows, columns);

/** Holds the share of the most complete language's texts English must have to be taken for the source. */
const ENGLISH_HAS = 0.9;
/** Matches the key of a plural form English has no use for. */
const MORE_FORMS = /(?:^|[._])(?:zero|two|few|many)$/;

function likelySource(
	rows: readonly Row[],
	columns: readonly ColumnKey[]
): ColumnKey | undefined {
	const texts = new Map(columns.map((c) => [c, 0]));
	for (const r of rows) {
		if (MORE_FORMS.test(String(r.key))) continue;
		for (const c of columns) {
			const v = r.cells[c];
			if (v !== undefined && v !== null && v !== '')
				texts.set(c, texts.get(c)! + 1);
		}
	}
	const mostOf = (of: readonly ColumnKey[]) =>
		of.reduce<ColumnKey | undefined>(
			(best, c) =>
				best === undefined || texts.get(c)! > texts.get(best)! ? c : best,
			undefined
		);
	const most = mostOf(columns);
	const english = mostOf(columns.filter((c) => /^en(?:[-_]|$)/i.test(c)));
	return english !== undefined
		&& texts.get(english)! >= texts.get(most!)! * ENGLISH_HAS
		? english
		: most;
}
