// Writes the aui file's options as a table, from the editor's schema: docs/aui-options.csv, which aui-file.md embeds.
import { csvField } from './formats/csv-field';
import { isPlainObject } from './guards';
import { stringify } from './json';
import { DAY, MOMENT } from './aui-options';

type Schema = Record<string, unknown>;

/** Names the table's columns, in order. */
export const OPTION_COLUMNS = [
	'option',
	'appliesTo',
	'kind',
	'values',
	'limits',
	'description'
] as const;

type Row = Record<(typeof OPTION_COLUMNS)[number], string>;

const asSchema = (s: unknown): Schema => (isPlainObject(s) ? s : {});
const branches = (s: Schema): Schema[] =>
	[...((s.anyOf ?? s.oneOf ?? []) as unknown[])].map(asSchema);
const unique = (words: string[]) => [...new Set(words.filter(Boolean))];

const TYPE_WORDS: Record<string, string> = {
	string: 'text',
	integer: 'whole number',
	number: 'number',
	boolean: 'true or false',
	null: 'null'
};

/** Puts a kind of several forms in brackets, where it follows "list of" or "object of". */
const inner = (kind: string) => (kind.includes(' or ') ? `(${kind})` : kind);

/** Says a kind of value in the plural, for a list of them: `text`, `whole numbers`, `fixed values`. */
function plural(kind: string) {
	if (kind === 'text' || kind.startsWith('(') || kind.startsWith('true'))
		return kind;
	return kind.includes(' of ') ? kind.replace(' of ', 's of ') : `${kind}s`;
}

/** Says in words what a schema takes: text, a whole number, a fixed value, a list of them… */
function kindOf(s: Schema): string {
	if (Array.isArray(s.enum)) return 'fixed value';
	if ('const' in s) return stringify(s.const);
	// A cell's value, as a filter or an expected change names it.
	if (Array.isArray(s.type)) return 'value';
	if (s.type === 'array')
		return `list of ${plural(inner(kindOf(asSchema(s.items))))}`;
	if (s.type === 'object')
		return s.properties
			? 'object'
			: `object of ${plural(inner(kindOf(asSchema(s.additionalProperties))))}`;
	if (typeof s.type === 'string') return TYPE_WORDS[s.type] ?? s.type;
	const kinds = unique(branches(s).map(kindOf));
	return kinds.length ? kinds.join(' or ') : 'any value';
}

/** Lists the fixed values a schema, or a list or one of its forms, takes. */
function valuesOf(s: Schema): string[] {
	if (Array.isArray(s.enum)) return s.enum.map(String);
	if (s.type === 'array') return valuesOf(asSchema(s.items));
	if (s.type === 'object' && !s.properties)
		return valuesOf(asSchema(s.additionalProperties));
	return unique(branches(s).flatMap(valuesOf));
}

const PATTERN_WORDS: Record<string, string> = {
	'\\S': 'not blank',
	[DAY.source]: 'as yyyy-mm-dd',
	[MOMENT.source]: 'as yyyy-mm-dd, or with a time: yyyy-mm-ddThh:mm'
};

/** Says in words the limits a schema sets beyond its kind: a range, a length, what an object needs. */
function limitsOf(s: Schema): string[] {
	const out: string[] = [];
	if (typeof s.minimum === 'number' && typeof s.maximum === 'number')
		out.push(`${s.minimum} to ${s.maximum}`);
	else if (typeof s.minimum === 'number') out.push(`at least ${s.minimum}`);
	if (isPlainObject(s.not) && 'const' in s.not)
		out.push(`not ${stringify(s.not.const)}`);
	if (s.minLength === 1) out.push('not empty');
	if (typeof s.pattern === 'string' && PATTERN_WORDS[s.pattern])
		out.push(PATTERN_WORDS[s.pattern]);
	if (typeof s.minItems === 'number' && s.minItems === s.maxItems)
		out.push(`${s.minItems} items`);
	else if (s.minItems === 1) out.push('at least 1 item');
	if (s.uniqueItems) out.push('each once');
	if (Array.isArray(s.required) && s.required.length)
		out.push(`needs ${s.required.join(' and ')}`);
	const needs = branches(s)
		.filter((b) => Array.isArray(b.required) && !b.type && !b.properties)
		.map((b) => (b.required as string[]).join(' and '));
	if (needs.length) out.push(`needs ${needs.join(' or ')}`);
	if (s.type === 'array') out.push(...limitsOf(asSchema(s.items)));
	// What one form needs belongs to that form's parts, which have rows of their own.
	for (const b of branches(s).filter((b) => b.type || b.properties))
		out.push(...limitsOf(b).filter((l) => !l.startsWith('needs ')));
	return unique(out);
}

/** Lists the named parts of an object option, from every form it takes; a part in several forms once. */
function partsOf(s: Schema): [string, Schema[]][] {
	const parts = new Map<string, Schema[]>();
	for (const form of [s, ...branches(s)])
		for (const [k, part] of Object.entries(asSchema(form.properties)))
			parts.set(k, [...(parts.get(k) ?? []), asSchema(part)]);
	return [...parts];
}

function row(option: string, appliesTo: string, forms: Schema[]): Row {
	return {
		option,
		appliesTo,
		kind: unique(forms.map(kindOf)).join(' or '),
		values: unique(forms.flatMap(valuesOf)).join(' | '),
		limits: unique(forms.flatMap(limitsOf)).join(', '),
		description: unique(
			forms.map((f) => (typeof f.description === 'string' ? f.description : ''))
		).join(' ')
	};
}

/**
 * Lists every option of the aui file, and the named parts of those that are objects (`convert.rate`), as
 * auiSchema gives them: on which keys each applies, what it takes, and what it does.
 */
export function optionRows(schema: Schema): Row[] {
	const root = asSchema(asSchema(asSchema(schema.properties).$).properties);
	const anyKey = asSchema(asSchema(schema.additionalProperties).properties);
	const rowsOf = ([name, option]: [string, unknown], appliesTo: string) => {
		const s = asSchema(option);
		return [
			row(name, appliesTo, [s]),
			...partsOf(s).map(([part, forms]) =>
				row(`${name}.${part}`, appliesTo, forms)
			)
		];
	};
	const entry = asSchema(asSchema(asSchema(root.files).items).properties);
	const inEntry = asSchema(asSchema(entry.$).properties);
	return [
		...Object.entries(root).flatMap((o) =>
			rowsOf(o, o[0] in anyKey ? 'any key' : '"$" only')
		),
		...Object.entries(inEntry)
			.filter(([name]) => !(name in root))
			.flatMap((o) => rowsOf(o, '"$" of a "files" entry'))
	];
}

/** Writes {@link optionRows} as CSV: a header first, lines ended by `\n`. */
export function optionsCsv(schema: Schema): string {
	const lines = [
		OPTION_COLUMNS,
		...optionRows(schema).map((r) => OPTION_COLUMNS.map((c) => r[c]))
	].map((cells) => cells.map(csvField).join(','));
	return `${lines.join('\n')}\n`;
}
