// Serilog's compact JSON logs (CLEF): one event per line, its own fields named with `@`. The rows stay
// as written; the log states how they show: a name for each field, the message filled in from its
// template, and the level CLEF means where a line leaves it out.
import { EACH, pathPattern, type AuiOptions, type FieldOptions } from '../aui';
import { renameColumnInAui } from '../aui-rename';
import { isPlainObject } from '../guards';
import { stringify } from '../json';
import { humanizeKey } from '../keys';
import { columnKey } from '../shape';

/** Names what each of CLEF's own fields holds; an aui file may call the field by this name too. */
const FIELDS: readonly (readonly [
	field: string,
	name: string,
	options?: FieldOptions
])[] = [
	['@t', 'time'],
	['@x', 'exception'],
	['@mt', 'template'],
	['@i', 'eventId', { format: 'plain' }],
	['@tr', 'traceId', { format: 'plain' }],
	['@sp', 'spanId', { format: 'plain' }],
	['@ps', 'parentSpanId', { format: 'plain' }],
	['@st', 'start']
];
/** Lists the fields the computed columns read, and the renderings a template's holes take: hidden. */
const READ_FROM = ['@l', '@m', '@r'];

/** Holds the level of an event that names none, as CLEF defines it. */
const DEFAULT_LEVEL = "'Information'";

/** Tells whether a log's rows are CLEF: every line has a time in `@t`, and some a template or a message. */
const isClef = (rows: readonly Record<string, unknown>[]) =>
	rows.length > 0
	&& rows.every((r) => typeof r['@t'] === 'string')
	&& rows.some((r) => '@mt' in r || '@m' in r);

/**
 * States how a CLEF log shows, for rows at the top of the document: time, level, message, exception
 * and template first, each under its name. A name one of the events' own properties has is left to it.
 */
export function clefOptions(
	rows: readonly Record<string, unknown>[]
): AuiOptions {
	if (!isClef(rows)) return {};
	const held = new Set<string>();
	for (const r of rows) for (const k of Object.keys(r)) held.add(k);
	const at = (key: string) => pathPattern([EACH, key]);
	const out: AuiOptions = {};
	const compute: Record<string, string> = {};
	const computed = (name: string, formula: string) => {
		if (held.has(name)) return;
		compute[name] = formula;
		out[at(name)] = { label: humanizeKey(name) };
	};
	const filled = `fill(@mt, row${held.has('@r') ? ', @r' : ''})`;
	if (!held.has('@mt')) computed('message', '@m');
	else computed('message', held.has('@m') ? `firstOf(@m, ${filled})` : filled);
	computed(
		'level',
		held.has('@l') ? `firstOf(@l, ${DEFAULT_LEVEL})` : DEFAULT_LEVEL
	);
	for (const [field, name, options] of FIELDS)
		if (held.has(field) && !held.has(name))
			out[at(field)] = { ...options, label: humanizeKey(name) };
	for (const field of READ_FROM)
		if (held.has(field)) out[at(field)] = { hidden: true };
	// A column a property's name kept from being worked out shows as written instead.
	if (held.has('message')) delete out[at('@m')];
	if (held.has('level')) delete out[at('@l')];
	out.$ = {
		columns: [
			'@t',
			...(held.has('level') ? ['@l'] : ['level']),
			...(held.has('message') ? ['@m'] : ['message']),
			// First seen on a later line, the exception's column comes where the line's other fields do.
			...('@x' in rows[0] ? ['@x'] : []),
			'@mt',
			'...'
		]
			.filter((c) => c === '...' || c in compute || held.has(c))
			.map(columnKey),
		...(Object.keys(compute).length && { compute })
	};
	return out;
}

/** Finds the template an event's message is filled in from, in a log that states so (clefOptions). */
export const isClefTemplate = (
	key: string | undefined,
	root: FieldOptions | undefined
) => key === '@mt' && !!root?.compute?.message?.includes('fill(@mt, row');

/**
 * Follows the names an aui file may call CLEF's fields by (`time`, `eventId`) to the fields themselves
 * (`@t`, `@i`), where the document's `stated` options are a CLEF log's: its keys, and the columns
 * its table options and formulas name. Formulas of its own join the log's `message` and `level`.
 */
export function withClefNames(
	auiOptions: AuiOptions,
	stated: AuiOptions | undefined
): AuiOptions {
	const at = (key: string) => pathPattern([EACH, key]);
	const own = stated?.$?.compute;
	if (!stated?.[at('@t')] || !(own?.message ?? own?.level)) return auiOptions;
	const names = FIELDS.filter(
		([field, name]) => stated[at(field)]?.label === humanizeKey(name)
	);
	const before = stringify(auiOptions);
	let text = before;
	for (const [field, name] of names)
		text = renameColumnInAui(text, [], name, field);
	const out = text === before ? auiOptions : (JSON.parse(text) as AuiOptions);
	const compute = out.$?.compute;
	// Its own formulas would replace the log's, option for option: the message would be gone.
	return isPlainObject(compute) && !compute.message && !compute.level
		? { ...out, $: { ...out.$, compute: { ...own, ...compute } } }
		: out;
}
