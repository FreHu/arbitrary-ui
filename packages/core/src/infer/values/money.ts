// Formats money: an amount's currency (its key, a field beside it, the row's), its stated scale, money
// objects and token amounts, and the amount in its currency's digits.
import type { FieldOptions } from '../aui';
import type { Formatted, FormatOptions } from '../values';
import {
	amountOf,
	isFiniteNumber,
	isPlainObject,
	NUMERIC_STRING
} from '../guards';
import { keyWords, wordsOf } from '../keys';
import { decimalsOf, formatNumber, ownDecimals } from './number-format';
import {
	CURRENCY_CODES,
	currencyWritten,
	SHARED_SIGNS,
	SIGN_OF
} from './numerals';
import { decimalPlacesIn, type DecimalText } from './written-digits';
import { numberFormat } from '../../i18n/intl';
import { own } from '../record';

export const MONEY_ANY = new Set([
	'amount',
	'amt',
	'price',
	'cost',
	'costs',
	'total',
	'subtotal',
	'balance',
	'salary',
	'fee',
	'fees',
	'revenue',
	'tax',
	'vat',
	'paid',
	'payment',
	'discount',
	'income',
	'spend',
	'spent',
	'budget',
	'charge',
	'refund',
	'wage',
	'profit',
	'notional',
	'pnl',
	'mrr',
	'arr'
]);

const CURRENCY_CODE = /^[A-Z]{3}$/;

/** Tells whether a currency is a sign several countries write. */
export const isSharedSign = (currency: string): boolean =>
	Object.hasOwn(SHARED_SIGNS, currency);

/** Gives a stated currency as a code, or as the sign it is. */
const stated = (currency: string | undefined): string | undefined =>
	currency && isSharedSign(currency) ? currency : currency?.toUpperCase();

/** Remembers which signs the currency of a code is written with. */
const signsOf = new Map<string, string>();

/** Names the currency of an amount written with `sign`: `$` is what is `named` for it, where that is a dollar or a peso. */
function currencyBySign(sign: string, named: string | undefined): string {
	const bare = sign.replace(/\.$/, '');
	if (Object.hasOwn(SIGN_OF, bare)) return SIGN_OF[bare];
	if (!isSharedSign(bare) || !named) return bare;
	let own = signsOf.get(named);
	if (own === undefined) {
		own = isCurrency(named)
			? (new Intl.NumberFormat('en', {
					style: 'currency',
					currency: named,
					currencyDisplay: 'narrowSymbol'
				})
					.formatToParts(1)
					.find((p) => p.type === 'currency')?.value ?? '')
			: '';
		signsOf.set(named, own);
	}
	return own === bare ? named : bare;
}

/** Returns a string naming a currency code in any case, upper-cased. */
function currencyCode(v: unknown): string | undefined {
	if (typeof v !== 'string') return undefined;
	if (isSharedSign(v)) return v;
	if (v.length !== 3) return undefined;
	const code = v.toUpperCase();
	return CURRENCY_CODE.test(code) ? code : undefined;
}

/** Lists sibling fields that name a row's currency. */
export const CURRENCY_KEYS = [
	'currency',
	'currencyCode',
	'currency_code',
	'curr',
	'ccy'
];

/** Finds the ISO code a row's currency field holds, if any. */
export function currencyOf(parent: unknown): string | undefined {
	if (!isPlainObject(parent)) return undefined;
	for (const k of CURRENCY_KEYS) {
		const c = currencyCode(parent[k]);
		if (c) return c;
	}
	return undefined;
}

/** Matches a field beside an amount whose name ends in a currency word: `priceCurrency`, `price_currency`. */
const CURRENCY_FIELD = /(?:^|_)(?:currency|currency_code)$|currency(?:code)?$/i;

/**
 * Finds fields beside an amount that name its own currency, as schema.org writes an Offer's
 * `priceCurrency` beside its `price` and money-rails a `price_currency` beside `price_cents`.
 * The field's words start the amount key's: the scale word may follow.
 */
function pairedCurrency(
	words: readonly string[],
	parent: unknown
): string | undefined {
	if (!isPlainObject(parent)) return undefined;
	const pairs = pairsOf(words);
	for (const key in parent) {
		let named = pairs.get(key);
		if (named === undefined) {
			named = namesCurrencyOf(words, key);
			pairs.set(key, named);
		}
		if (!named) continue;
		const code = currencyCode(parent[key]);
		if (code) return code;
	}
	return undefined;
}

/** Decides whether field `key` names the currency of the amount whose key has `words`. */
function namesCurrencyOf(words: readonly string[], key: string): boolean {
	if (!CURRENCY_FIELD.test(key)) return false;
	const field = keyWords(key.replace(CURRENCY_FIELD, ''));
	if (field.length === 0 || field.length > words.length) return false;
	return field.every((w, i) => words[i] === w);
}

/**
 * Remembers, per amount key's words, which fields name its currency: every row of a column asks
 * about the same few fields, and a regex per field per row took most of splitting a million rows
 * by currency. Keyed by keyWords' own arrays, so it lets go when keyWords' cache does.
 */
const pairsMade = new WeakMap<readonly string[], Map<string, boolean>>();

function pairsOf(words: readonly string[]): Map<string, boolean> {
	let pairs = pairsMade.get(words);
	if (!pairs) {
		pairs = new Map();
		pairsMade.set(words, pairs);
	}
	return pairs;
}

/** Finds the key's own currency (`total_price_usd`) first: it names that amount's, over the row's. */
export function currencyFor(
	words: readonly string[],
	parent: unknown
): string | undefined {
	const suffix = words.at(-1)?.toUpperCase();
	if (
		suffix
		&& words.length > 1
		&& CURRENCY_CODE.test(suffix)
		&& KNOWN_CURRENCIES.has(suffix)
	)
		return suffix;
	return pairedCurrency(words, parent) ?? currencyOf(parent);
}

/**
 * Finds the currency column `key`'s amount is in, in a row with `cells`, as formatting it would: a money
 * object's own or the one its text writes, the option's, the key's suffix, a field beside it, the row's.
 */
export function currencyIn(
	key: string,
	cells: Record<string, unknown>,
	fieldOptions?: FieldOptions
): string | undefined {
	const v = cells[key];
	const sign =
		typeof v === 'string'
			? currencyWritten(v, fieldOptions?.marks)
			: moneyOf(v)?.currency;
	return currencyBeside(sign, wordsOf(key, fieldOptions), cells, fieldOptions);
}

/** Finds the currency of an amount beside which its cell writes `sign`, or none, in a row with `cells`. */
export function currencyBeside(
	sign: string | undefined,
	words: readonly string[],
	cells: unknown,
	fieldOptions?: FieldOptions
): string | undefined {
	if (sign && CURRENCY_CODE.test(sign)) return sign;
	const named = stated(fieldOptions?.currency) ?? currencyFor(words, cells);
	return sign === undefined ? named : currencyBySign(sign, named);
}

/** Lists key words stating an amount's scale: money-rails' `price_cents`, Google Ads' `cost_micros`. */
export const CENTS_LAST = new Set(['cents', 'pence']);
export const MICROS_LAST = new Set(['micros']);
/** Tells whether a key states its amount's scale: the number in the file isn't in the currency's own unit. */
export const statesScale = (words: readonly string[]): boolean => {
	const last = words.at(-1) ?? '';
	return CENTS_LAST.has(last) || MICROS_LAST.has(last);
};
const RATES = new Set(['rate', 'percent', 'pct', 'percentage']);
/** Decides whether a key names a rate (VAT, interest, `fee_percent`): a currency beside it is the row's, not this number's. */
export const namesRate = (last: string) => RATES.has(last);
/** Lists the words of a key whose cents are parts of a semitone, no money. */
const PITCH = new Set(['pitch', 'tune', 'tuning', 'detune', 'transpose']);
/** Decides whether a number is an amount by its key (`total`, not `taxRate`) or an option's currency. */
export const namesAmount = (
	words: readonly string[],
	fieldOptions?: FieldOptions
): boolean =>
	(words.some((w) => MONEY_ANY.has(w)) && !namesRate(words.at(-1) ?? ''))
	|| (CENTS_LAST.has(words.at(-1) ?? '') && !words.some((w) => PITCH.has(w)))
	|| !!fieldOptions?.currency;

/**
 * Lists how the IDs of Stripe's objects with amounts start, by their `object` field: `ch_3PaX…`. Stripe documents every
 * amount on them as an integer in the currency's smallest unit (2000 is $20.00).
 */
const STRIPE_IDS = new Map(
	Object.entries({
		application_fee: 'fee',
		balance_transaction: 'txn',
		charge: 'ch|py',
		'checkout.session': 'cs',
		'climate.order': 'climorder',
		credit_note: 'cn',
		customer: 'cus',
		customer_balance_transaction: 'cbtxn',
		customer_cash_balance_transaction: 'ccsbtxn',
		dispute: 'dp|du',
		fee_refund: 'fr',
		'financial_connections.transaction': 'fctxn',
		invoice: 'in',
		invoiceitem: 'ii',
		'issuing.authorization': 'iauth',
		'issuing.dispute': 'idp',
		'issuing.settlement': 'ise',
		'issuing.transaction': 'ipi',
		item: 'li',
		line_item: 'il|li',
		payment_intent: 'pi',
		payment_link: 'plink',
		payout: 'po',
		plan: 'plan|price',
		price: 'price',
		quote: 'qt',
		refund: 're|pyr',
		source: 'src',
		source_transaction: 'srctxn',
		'tax.calculation': 'taxcalc',
		topup: 'tu',
		transfer: 'tr',
		transfer_reversal: 'trr',
		'treasury.credit_reversal': 'credrev',
		'treasury.debit_reversal': 'debrev',
		'treasury.inbound_transfer': 'ibt',
		'treasury.outbound_payment': 'obp',
		'treasury.outbound_transfer': 'obt',
		'treasury.received_credit': 'rc',
		'treasury.received_debit': 'rd',
		'treasury.transaction': 'trxn'
	}).map(([kind, starts]) => [kind, new RegExp(`^(?:${starts})_[A-Za-z0-9]`)])
);

/** Marks the fields a table's Stripe objects share (commonFields): their IDs, which say they are Stripe's, differ. */
export const FROM_STRIPE = Symbol('from Stripe');

/**
 * Tells whether an item is one of Stripe's objects. `object: "price"` alone may be anyone's, so its `livemode` field has
 * to be there too, which a kind Stripe adds later has as well, or an ID as Stripe writes that kind's: a refund, a
 * checkout's line and a few others come without `livemode`.
 */
export function isStripeObject(item: unknown): boolean {
	if (!isPlainObject(item) || typeof item.object !== 'string') return false;
	return (
		FROM_STRIPE in item
		|| typeof item.livemode === 'boolean'
		|| (typeof item.id === 'string'
			&& !!STRIPE_IDS.get(item.object)?.test(item.id))
	);
}

/**
 * Names whose count of smallest units an amount is in: the currency's own (`price_minor`), or Stripe's, which
 * differs from it.
 */
export type MinorUnit = 'minor' | 'stripe';

/**
 * Lists the currencies whose smallest unit isn't a hundredth, by its decimals, as ISO 4217 has them. `Intl` can't say:
 * it knows how prices are written, so no fillér for the forint, and browsers differ.
 */
const ISO_DECIMALS = decimalsByCode({
	0: 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF',
	3: 'BHD IQD JOD KWD LYD OMR TND',
	4: 'CLF UYW'
});

/**
 * Lists the same for Stripe's API (https://docs.stripe.com/currencies). It counts ISK and UGX in hundredths, though
 * they have none.
 */
const STRIPE_DECIMALS = decimalsByCode({
	0: 'BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF',
	3: 'BHD JOD KWD OMR TND'
});

function decimalsByCode(
	codes: Record<number, string>
): ReadonlyMap<string, number> {
	return new Map(
		Object.entries(codes).flatMap(([decimals, list]) =>
			list.split(' ').map((code) => [code, Number(decimals)] as const)
		)
	);
}

/** Says how many of a currency's smallest units make one of it: 100 for USD, 1 for JPY; 100 for an unknown one. */
export function minorPerWhole(
	currency: string | undefined,
	unit: MinorUnit
): number {
	const code = currency && (own(SHARED_SIGNS, currency) ?? currency);
	const known = unit === 'stripe' ? STRIPE_DECIMALS : ISO_DECIMALS;
	return 10 ** ((code ? known.get(code) : undefined) ?? 2);
}

const minorUnits = new Map<string, number | undefined>();

/**
 * Gives the decimals a currency's amounts are written with: 2 for USD, 0 for JPY, 3 for KWD; `fallback` for none or an
 * unknown code. What an amount in its smallest unit is divided by is minorPerWhole's.
 */
export function minorDigits(
	currency: string | undefined,
	fallback = 2
): number {
	if (!currency) return fallback;
	if (!minorUnits.has(currency)) {
		let d: number | undefined;
		try {
			d = new Intl.NumberFormat('en', {
				style: 'currency',
				currency: own(SHARED_SIGNS, currency) ?? currency
			}).resolvedOptions().maximumFractionDigits;
		} catch {
			d = undefined;
		}
		minorUnits.set(currency, d);
	}
	return minorUnits.get(currency) ?? fallback;
}

/**
 * Guesses what an amount is divided by from its key or its object, and gives the words saying so; none when the
 * amount is in whole units, nothing says otherwise, or the `multiplier` option states what its number stands for.
 */
function amountScale(
	words: readonly string[],
	parent: unknown,
	currency: string | undefined,
	fieldOptions?: FieldOptions
): { by: number; as: string } | undefined {
	if (fieldOptions?.multiplier !== undefined) return undefined;
	const last = words.at(-1) ?? '';
	if (MICROS_LAST.has(last)) return { by: 1e6, as: 'micros' };
	// Cents are hundredths by the word itself; "minor" needs the currency's own digits.
	if (CENTS_LAST.has(last)) return { by: 100, as: last };
	if (last === 'minor' && currency)
		return { by: minorPerWhole(currency, 'minor'), as: last };
	// Stripe has no such field: `amount_EUR` in its object was converted, and holds whole euros.
	const own =
		words.length > 1
		&& (last === 'converted'
			|| (last.length === 3 && isCurrency(last.toUpperCase())));
	if (currency && !own && isStripeObject(parent))
		return {
			by: minorPerWhole(currency, 'stripe'),
			as: 'minor units, as Stripe sends them'
		};
	return undefined;
}

/**
 * Says how much one number of an amount's column stands for in the item `parent`: the `multiplier` its options state,
 * else what its key or its object says, 0.01 for one in cents. 1 where nothing does.
 */
export function scaleIn(
	words: readonly string[],
	parent: unknown,
	fieldOptions?: FieldOptions
): number {
	const currency = stated(fieldOptions?.currency) ?? currencyFor(words, parent);
	return (
		fieldOptions?.multiplier
		?? 1 / (amountScale(words, parent, currency)?.by ?? 1)
	);
}

/** Holds an amount in its currency's own unit: 12.5 for the 1250 of `total_cents`. */
export interface WholeAmount {
	amount: number;
	currency?: string;
	/** Names the scale the number in the file has: `cents`. */
	scale?: string;
}

/**
 * Reads the number `n` of an amount's cell, a `multiplier` in it, as the whole units the cell shows: divided by
 * the scale its key or its object states, where no `multiplier` does. Whether a cell shows an amount at all, cellAmounts tells.
 */
export function wholeAmount(
	n: number,
	words: readonly string[],
	parent: unknown,
	fieldOptions?: FieldOptions
): WholeAmount {
	const currency = stated(fieldOptions?.currency) ?? currencyFor(words, parent);
	const scale = amountScale(words, parent, currency, fieldOptions);
	return {
		amount: scale ? n / scale.by : n,
		...(currency && { currency }),
		...(scale && { scale: scale.as })
	};
}

/**
 * Tells whether an amount can only be a whole number: its key or object states the smallest unit
 * (`price_cents`, Stripe's), or its currency has none (yen).
 */
export function isWholeAmount(
	words: readonly string[],
	parent: unknown
): boolean {
	const currency = currencyFor(words, parent);
	return (
		!!amountScale(words, parent, currency)
		|| (!!currency && minorPerWhole(currency, 'minor') === 1)
	);
}

/** Remembers the currencies the browser can format as such; BTC, ETH and the like it can't, and rounds to cents. */
let currencies: Set<string> | undefined;
export function isCurrency(code: string): boolean {
	currencies ??= new Set(
		typeof Intl.supportedValuesOf === 'function'
			? Intl.supportedValuesOf('currency')
			: []
	);
	return currencies.size === 0 || currencies.has(code);
}

const KNOWN_CURRENCIES = new Set(CURRENCY_CODES);

const MONEY_FIELDS = new Set([
	'amount',
	'value',
	'currencyCode',
	'currency',
	'__typename'
]);
/** Matches JSON-LD's type for money: `MonetaryAmount`, `schema:MonetaryAmount`, or its full address. */
const MONETARY_AMOUNT = /(^|[/:])MonetaryAmount$/;

/**
 * Reads an amount with its currency as one object, as GraphQL APIs send money (Shopify's MoneyV2:
 * `{ amount: "24.90", currencyCode: "EUR" }`) and schema.org its MonetaryAmount
 * (`{ value: 19.99, currency: "USD" }`). Nothing else may ride along.
 */
export function moneyOf(
	v: unknown
): { amount: number; currency: string } | undefined {
	if (
		!isPlainObject(v)
		|| !Object.keys(v).every(
			(k) =>
				MONEY_FIELDS.has(k)
				|| (k === '@type' && MONETARY_AMOUNT.test(String(v[k])))
		)
	)
		return undefined;
	const code = currencyCode(v.currencyCode ?? v.currency);
	if (!code) return undefined;
	const amount = v.amount ?? v.value;
	const n =
		typeof amount === 'string' && NUMERIC_STRING.test(amount)
			? Number(amount)
			: amount;
	return isFiniteNumber(n) ? { amount: n, currency: code } : undefined;
}

/**
 * Reads a cell as the number a chart, a strip or a filter measures: what amountOf reads (a number, digits in a
 * string), else the amount beside a currency.
 */
export const amountIn = (v: unknown): number | undefined =>
	amountOf(v) ?? moneyOf(v)?.amount;

/**
 * Tells whether a cell states its amount's currency itself: a money object, or a text such as `$9.50` in a column with
 * these options.
 */
export const statesCurrency = (
	v: unknown,
	ofColumn: FieldOptions | undefined
): boolean =>
	typeof v === 'string'
		? currencyWritten(v, ofColumn?.marks) !== undefined
		: moneyOf(v) !== undefined;

/** Writes `906569258119962241` at 18 decimals exactly: 0.906569258119962241. */
function tokenAmountText(
	amount: string,
	decimals: number,
	locale?: string
): string {
	const negative = amount.startsWith('-');
	const value = BigInt(negative ? amount.slice(1) : amount);
	const scale = 10n ** BigInt(decimals);
	const whole = value / scale;
	const rest = value % scale;
	const wholeText = numberFormat(locale, { maximumFractionDigits: 0 }).format(
		negative ? -whole : whole
	);
	if (rest === 0n) return wholeText;
	const fraction = rest.toString().padStart(decimals, '0').replace(/0+$/, '');
	// -0.5: Intl formats -0n as 0, so the sign goes on the text.
	const sign = negative && whole === 0n ? '-' : '';
	return `${sign}${wholeText}.${fraction}`;
}

/** Reads the token a `{ amount, decimals }` object means: a symbol when it names one, `uiAmountString` when Solana sends it. */
export function tokenAmount(
	value: Record<string, unknown>,
	o: FormatOptions
): Formatted | undefined {
	const decimals = value.decimals;
	if (
		typeof decimals !== 'number'
		|| !Number.isInteger(decimals)
		|| decimals < 0
		|| decimals > 36
	)
		return undefined;
	const raw = value.amount;
	let scaled: string | undefined;
	if (typeof raw === 'string' && /^-?\d+$/.test(raw.trim()))
		scaled = tokenAmountText(raw.trim(), decimals, o.locale);
	// A bare JSON integer past 2^53 arrives as a bigint: the case this is for (906569258119962241).
	else if (
		typeof raw === 'bigint'
		|| (typeof raw === 'number' && Number.isInteger(raw))
	)
		scaled = tokenAmountText(String(raw), decimals, o.locale);
	const human =
		typeof value.uiAmountString === 'string'
		&& NUMERIC_STRING.test(value.uiAmountString.trim())
			? value.uiAmountString.trim()
			: scaled;
	if (human === undefined) return undefined;
	const symbol = ['symbol', 'asset', 'token', 'currency']
		.map((k) => value[k])
		.find(
			(s): s is string =>
				typeof s === 'string' && /^[A-Za-z0-9.$-]{1,12}$/.test(s)
		);
	return {
		kind: 'number',
		text: symbol ? `${human} ${symbol}` : human,
		title: `${String(raw)} × 10^-${decimals}`,
		align: 'right'
	};
}

/**
 * Formats an amount as money, when a currency is stated for it (an option, the key's suffix, a sibling field,
 * a money object) or `stated` says the reader asked for money. Nothing stating one, it is a number:
 * a paginator's `total: 194` is not $194.00, and a stated scale (`price_cents`) still applies.
 */
export function formatMoney(
	n: number,
	words: readonly string[],
	parent: unknown,
	o: FormatOptions,
	raw: string,
	fieldOptions?: FieldOptions,
	stated = false,
	/** Holds the digits the amount was written with, where its double holds fewer (written-digits.ts). */
	written?: DecimalText
): Formatted {
	const { amount, currency, scale } = wholeAmount(
		n,
		words,
		parent,
		fieldOptions
	);
	n = amount;
	if (scale) raw = `${raw} (${scale})`;
	// Formatted from the digits written, unless a scale divided the amount.
	const exact = !scale && written !== undefined ? written : n;
	const own = Math.min(
		typeof exact === 'number' ? ownDecimals(exact) : decimalPlacesIn(exact),
		fieldOptions?.maxDecimals ?? Infinity
	);
	if (!currency && !stated)
		return {
			kind: 'number',
			...(scale && { stated: true as const }),
			text: formatNumber(exact, o, fieldOptions),
			title: raw,
			align: 'right'
		};
	// Decimals the options set win; else the currency's own, or cents, but never fewer than the amount has:
	// an LLM call's $0.000135 isn't $0.00.
	const usual =
		currency && (isSharedSign(currency) || isCurrency(currency))
			? minorDigits(currency)
			: 2;
	let digits: Intl.NumberFormatOptions = {
		minimumFractionDigits: Math.min(usual, 2),
		maximumFractionDigits: Math.min(Math.max(usual, own), 100)
	};
	if (fieldOptions?.decimals !== undefined)
		digits = decimalsOf(fieldOptions, 2);
	let text: string;
	try {
		const sign = currency !== undefined && isSharedSign(currency);
		if (currency && (sign || isCurrency(currency)))
			text = numberFormat(o.locale, {
				style: 'currency',
				currency: sign ? SHARED_SIGNS[currency] : currency,
				...(sign && { currencyDisplay: 'narrowSymbol' }),
				...digits,
				minimumFractionDigits: fieldOptions?.decimals ?? usual
			}).format(exact);
		// A code the browser has no currency for (BTC): the amount as precise as it is, the code after it.
		else if (currency && /^[A-Z]{3,5}$/.test(currency))
			text = `${numberFormat(o.locale, { maximumFractionDigits: Math.min(own, 100) }).format(exact)} ${currency}`;
		else text = numberFormat(o.locale, digits).format(exact);
	} catch {
		// An invalid currency code from an option throws; show the number rather than nothing.
		text = numberFormat(
			o.locale,
			decimalsOf({ decimals: fieldOptions?.decimals ?? 2 }, 2)
		).format(n);
	}
	return {
		kind: 'money',
		text,
		title: raw,
		align: 'right',
		tone: n < 0 ? 'bad' : undefined
	};
}

/** Finds a single unambiguous currency on the row itself or one of its direct object fields (`payment.currency`). */
export function rowCurrency(
	cells: Record<string, unknown>
): string | undefined {
	const direct = currencyOf(cells);
	if (direct) return direct;
	const found = new Set<string>();
	for (const v of Object.values(cells)) {
		if (!isPlainObject(v)) continue;
		const c = currencyOf(v);
		if (c) found.add(c);
		if (found.size > 1) return undefined;
	}
	return found.size === 1 ? [...found][0] : undefined;
}
