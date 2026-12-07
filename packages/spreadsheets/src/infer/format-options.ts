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
import { dateParts, type SheetTable } from './document';

/**
 * Builds the options for each sheet's columns: the format most of a column's cells with a value have
 * (`$.Orders[].Amount` gets `{ format: 'money', currency: 'EUR', decimals: 2 }`), and its heading
 * as written in the sheet where the viewer would spell a field's name otherwise (`Customer no.`).
 */
export function optionsFromFormats(tables: readonly SheetTable[]): AuiOptions {
	const out: AuiOptions = {};
	// A heading as written: the viewer spells a field's name as a heading (`Monthly Totals`).
	const written = (name: string) =>
		humanizeKey(name) === name ? {} : { label: name };
	for (const t of tables) {
		// The sheet's column order, where its records wouldn't keep it: a heading such as `2025`, or a
		// grid's letters, whose first row may name C before A.
		const table = {
			...written(t.name),
			...((t.grid || reordersAsKeys(t.columns)) && {
				columns: t.columns.map(columnKey)
			})
		};
		if (Object.keys(table).length) out[pathPattern([t.name])] = table;
		// A grid's column mixes kinds: each cell keeps its own format in its value, none is the column's.
		if (t.grid) continue;
		for (const column of t.columns) {
			const code = commonFormat(t, column);
			const fieldOptions = {
				...(code !== undefined && optionsOf(code)),
				...written(column)
			};
			if (Object.keys(fieldOptions).length)
				out[pathPattern([t.name, EACH, column])] = fieldOptions;
		}
	}
	return out;
}

/** Finds the format most of a column's cells with a value have; undefined when none has one. */
function commonFormat(t: SheetTable, column: string): string | undefined {
	const counts = new Map<string, number>();
	t.records.forEach((r, i) => {
		const code = t.formats[column][i];
		if (column in r && code) counts.set(code, (counts.get(code) ?? 0) + 1);
	});
	let best: string | undefined;
	let most = 0;
	for (const [code, n] of counts) if (n > most) [best, most] = [code, n];
	return best;
}

/**
 * Reads what a format code says about its values: text kept as written, a percentage, money in a
 * currency, a number's decimals, or which parts of a date show. Undefined for what it doesn't
 * know (fractions, scientific notation) or what says nothing (General).
 */
export function optionsOf(code: string): FieldOptions | undefined {
	// A positive;negative;zero;text code: the first section speaks for the number.
	const section = sections(code)[0];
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
	const decimals = /\.([0#]+)/.exec(bare)?.[1].length ?? 0;
	if (bare.includes('%'))
		return { format: 'percent', sourceUnit: 'fraction', decimals };
	const currency = currencyOf(section);
	if (currency !== undefined)
		return {
			format: 'money',
			...(currency && { currency }),
			decimals
		};
	return { format: 'number', decimals };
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
