// Turns what a workbook's author set into options: its columns show as Excel showed them, under the
// headings as written.
import {
	EACH,
	pathPattern,
	type FieldOptions,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import { humanizeKey, reordersAsKeys } from '@arbitrary-ui/core/infer/keys';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import type { NumberLook } from '@arbitrary-ui/core/infer/values/cell-looks';
import { GRID_ROW } from '@arbitrary-ui/core/infer/column-letters';
import { hiddenLabel } from '@arbitrary-ui/core/input/not-shown';
import { cellLooksOf } from './cell-looks';
import { dateParts, type SheetTable } from './document';

/**
 * Builds the options for each sheet's columns: the format most of a column's cells with a value have
 * (`$.Orders[].Amount` gets `{ format: 'money', currency: 'EUR', decimals: 2 }`), and its heading
 * as written in the sheet where the viewer would spell a field's name otherwise (`Customer no.`). A cell whose
 * format says something else keeps its own (cellLooksOf), and what the sender hid says so in its heading.
 */
export function optionsFromFormats(tables: readonly SheetTable[]): AuiOptions {
	const out: AuiOptions = {};
	// A heading as written: the viewer spells a field's name as a heading (`Monthly Totals`).
	const written = (name: string) =>
		humanizeKey(name) === name ? {} : { label: name };
	const names = tables.map((t) => t.name);
	if (reordersAsKeys(names)) out.$ = { keyOrder: names };
	for (const t of tables) {
		const columns: Record<string, FieldOptions> = {};
		if (t.grid) columns[GRID_ROW] = ROW_NUMBER;
		else
			for (const column of t.columns) {
				const code = commonFormat(t, column);
				const stated = code === undefined ? undefined : optionsOf(code);
				if (stated) columns[column] = stated;
			}
		const cellLooks = cellLooksOf(t, columns);
		// The sheet's column order, where its records wouldn't keep it: a heading such as `2025`, or a
		// grid's letters, whose first row may name C before A.
		const table = {
			...(t.hidden ? { label: hiddenLabel(t.name) } : written(t.name)),
			...(cellLooks && { cellLooks }),
			...((t.grid || reordersAsKeys(t.columns)) && {
				columns: t.columns.map(columnKey)
			})
		};
		if (Object.keys(table).length) out[pathPattern([t.name])] = table;
		for (const column of t.columns) {
			const hidden = t.hiddenColumns?.has(column);
			const fieldOptions = {
				...columns[column],
				...(hidden
					? { label: hiddenLabel(column) }
					: !t.grid && written(column))
			};
			if (Object.keys(fieldOptions).length)
				out[pathPattern([t.name, EACH, column])] = fieldOptions;
		}
	}
	return out;
}

/** Shows a grid's row numbers as Excel does: 1024. */
const ROW_NUMBER: FieldOptions = {
	format: 'number',
	decimals: 0,
	look: { ungrouped: 'always' }
};

/** Finds the format most of a column's cells with a value have; undefined when most have none. */
function commonFormat(t: SheetTable, column: string): string | undefined {
	const counts = new Map<string, number>();
	t.records.forEach((r, i) => {
		// A text or an error in a column of amounts says nothing of how those show.
		const code = t.formats[column][i];
		if (!(column in r) || (!code && typeof r[column] !== 'number')) return;
		counts.set(code ?? '', (counts.get(code ?? '') ?? 0) + 1);
	});
	let best: string | undefined;
	let most = 0;
	for (const [code, n] of counts) if (n > most) [best, most] = [code, n];
	return best || undefined;
}

/**
 * Reads what a format code says about its values: text kept as written, a percentage, money in a
 * currency, a number's decimals, or which parts of a date show. Undefined for what it doesn't
 * know (fractions, scientific notation) or what says nothing (General).
 */
export function optionsOf(code: string): FieldOptions | undefined {
	// A positive;negative;zero;text code: the first section speaks for the number. One for some numbers only
	// (`[<1]0.00`) says nothing of the rest.
	const section = sections(code)[0];
	if (/\[[<>=]/.test(section)) return undefined;
	const clock = clockOf(section);
	if (clock) return { look: { clock } };
	if (section.trim() === '@') return { format: 'text' };
	const bare = section.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '');
	if (isDateCode(bare)) {
		const { date, time } = dateParts(code);
		// A time of day alone shows as written: it's text with no date for a date option to read.
		if (!date) return undefined;
		if (time) return { dateFormat: 'datetime' };
		// A month and year with no day (`mmm yyyy`, `mmmm yy`): a month's figure, as a report heads it.
		if (!/d/i.test(bare) && /y/i.test(bare)) return { dateFormat: 'month' };
		return { dateFormat: 'date' };
	}
	if (/[?/]|E[+-]/i.test(bare)) return undefined;
	if (!/[0#]/.test(bare)) return undefined;
	const decimals = /\.,*([0#]+)/.exec(bare)?.[1].length ?? 0;
	const currency = currencyOf(section);
	const look = numberLook(section, bare, currency !== undefined);
	const looks = look && { look };
	if (bare.includes('%'))
		return { format: 'percent', sourceUnit: 'fraction', decimals, ...looks };
	if (currency !== undefined)
		return {
			format: 'money',
			...(currency && { currency }),
			decimals,
			...looks
		};
	return { format: 'number', decimals, ...looks };
}

/**
 * Reads what a number's section says beyond its decimals: whole numbers without a separator of thousands, as years and codes are, zeros in front (`00000`), a
 * scale (each comma after the digits divides by a thousand) and what is written around the number (`0.0" bps"`).
 * `money` says the section names a currency, which shows as one.
 */
function numberLook(
	section: string,
	bare: string,
	money: boolean
): NumberLook | undefined {
	const [whole, fraction = ''] = bare.replace(/[^0#,.]/g, '').split('.');
	const scale =
		(/,+$/.exec(whole)?.[0].length ?? 0)
		+ (/[0#](,+)$/.exec(fraction)?.[1].length ?? 0);
	const zeros = /^0{2,}$/.test(whole) && !fraction ? whole.length : 0;
	const [before, after] = around(section);
	// Bookkeeping that shows a positive amount in parentheses counts it as less.
	const turned = before.endsWith('(') && after.startsWith(')');
	const times = (turned ? -1 : 1) * 1000 ** -scale;
	const own = (text: string) =>
		text && (!money || !isSign(text)) ? text : undefined;
	const look: NumberLook = {
		...(!bare.includes('%')
			&& !fraction
			&& !/[0#],+[0#]/.test(whole) && { ungrouped: 'always' as const }),
		...(zeros && { digits: zeros }),
		...(times !== 1 && { times }),
		...(!turned && own(before) !== undefined && { before: own(before) }),
		...(!turned && own(after) !== undefined && { after: own(after) })
	};
	return Object.keys(look).length ? look : undefined;
}

/** Finds the clock a format of elapsed time writes: `[h]:mm` hours and minutes, however many hours. */
function clockOf(section: string): NumberLook['clock'] {
	const code = section.replace(/"[^"]*"|\\./g, '');
	const first = /\[(h|m|s)+\]/i.exec(code)?.[1].toLowerCase();
	const seconds = /s/i.test(code.replace(/\[[^\]]*\]/g, ''));
	if (first === 'h') return seconds ? 'h:mm:ss' : 'h:mm';
	if (first === 'm') return 'm:ss';
	return first ? 's' : undefined;
}

/** Tells whether a text around a number is only its currency's sign. */
const isSign = (text: string) => currencyOf(`"${text.trim()}"0`) !== undefined;

/** Gives the text a section writes before and after its digits, padding and fill aside. */
function around(section: string): [string, string] {
	const parts: ['text' | 'digits', string][] = [];
	const tokens =
		/"([^"]*)"|\\(.)|\[[^\]]*\]|_.|\*.|([0#?][0#?,.]*|\.[0#?,]+)|(.)/g;
	for (const [, quoted, escaped, digits, bare] of section.matchAll(tokens)) {
		if (digits !== undefined) parts.push(['digits', '']);
		else if (quoted !== undefined || escaped !== undefined)
			parts.push(['text', quoted ?? escaped]);
		else if (bare !== undefined && !/[%€£¥₹₽₩₺₴$]/.test(bare))
			parts.push(['text', bare]);
	}
	const first = parts.findIndex(([kind]) => kind === 'digits');
	const last = parts.findLastIndex(([kind]) => kind === 'digits');
	const text = (some: typeof parts) => some.map(([, s]) => s).join('');
	return [
		text(parts.slice(0, first)).trimStart(),
		text(parts.slice(last + 1)).trimEnd()
	];
}

/** Splits a format code at its section separators, leaving those inside quotes and brackets. */
function sections(code: string): string[] {
	const out = [''];
	let quoted = false;
	let bracketed = false;
	for (let i = 0; i < code.length; i++) {
		const c = code[i];
		if (c === '\\' && !quoted) {
			out[out.length - 1] += c + (code[++i] ?? '');
			continue;
		}
		if (c === '"') quoted = !quoted;
		else if (!quoted && c === '[') bracketed = true;
		else if (!quoted && c === ']') bracketed = false;
		if (c === ';' && !quoted && !bracketed) out.push('');
		else out[out.length - 1] += c;
	}
	return out;
}

/** Tells a date or time code from a number's, once quoted text and brackets are gone. */
const isDateCode = (bare: string) =>
	/[ymdhs]/i.test(bare.replace(/E[+-]/gi, ''));

/**
 * Finds the currency a format code shows: `[$€-407]` → EUR, `[$USD]` → USD, `"Kč"` → CZK. Empty for
 * a currency sign it can't name (`kr` without a locale); undefined for no currency at all.
 */
export function currencyOf(code: string): string | undefined {
	const tagged = /\[\$([^\]-]*)(?:-([0-9a-f]+))?\]/i.exec(code);
	if (tagged) {
		const [, sign, locale] = tagged;
		if (sign) return currencyOfSign(sign, locale) ?? '';
	}
	// A sign written as text: quoted, after a backslash, or one Excel writes bare (€, £, $).
	const written = [...code.matchAll(/"([^"]+)"|\\(.)|([€£¥₹₽₩₺₴$])/g)].map(
		(m) => (m[1] ?? m[2] ?? m[3]).trim()
	);
	for (const sign of written) {
		const code3 = currencyOfSign(sign, undefined);
		if (code3 !== undefined) return code3;
	}
	return undefined;
}

/** Names the ISO currency of a sign Excel writes, by the locale (LCID) beside it where the sign is shared. */
function currencyOfSign(sign: string, locale: string | undefined) {
	if (/^[A-Z]{3}$/.test(sign)) return sign;
	if (sign === '$') return DOLLARS[locale?.toUpperCase() ?? ''] ?? 'USD';
	if (sign === 'kr' || sign === 'kr.')
		return KRONER[locale?.toUpperCase() ?? ''] ?? '';
	return SIGNS[sign];
}

const SIGNS: Record<string, string> = {
	'€': 'EUR',
	'£': 'GBP',
	'¥': 'JPY',
	'₹': 'INR',
	'₽': 'RUB',
	'₩': 'KRW',
	'₺': 'TRY',
	'₴': 'UAH',
	Kč: 'CZK',
	zł: 'PLN',
	Ft: 'HUF',
	lei: 'RON',
	CHF: 'CHF',
	'Fr.': 'CHF',
	R$: 'BRL'
};

/** Names a dollar by Windows' locale ID: en-CA, en-AU, en-NZ, es-MX, en-SG, en-HK. */
const DOLLARS: Record<string, string> = {
	'409': 'USD',
	'1009': 'CAD',
	C09: 'AUD',
	'1409': 'NZD',
	'80A': 'MXN',
	'4809': 'SGD',
	'3C09': 'HKD'
};

/** Names kroner and kronor by Windows' locale ID: sv-SE, nb-NO, nn-NO, da-DK, is-IS. */
const KRONER: Record<string, string> = {
	'41D': 'SEK',
	'414': 'NOK',
	'814': 'NOK',
	'406': 'DKK',
	'40F': 'ISK'
};
