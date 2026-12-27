/**
 * Writes what each locale a file can be stated in writes (packages/core/src/infer/values/source-locales.ts): the marks
 * in a number, the order of a date, the months' names, a 12-hour clock. Taken from this Node's Intl once and kept,
 * so a file reads the same in every browser and on the command line: browsers leave out languages, and two versions
 * of the same data differ (`fr-CH`, `sv-FI`).
 *
 *   node scripts/source-locales.ts
 *
 * Run it to add a locale to TAGS. Look at the diff: a changed line changes how files already stated in it read.
 */
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

/** Lists the languages, each written as in its first region, and the regions that go with it. */
const TAGS: Record<string, string> = {
	bg: 'BG',
	cs: 'CZ',
	da: 'DK',
	de: 'DE AT BE CH LI LU',
	el: 'GR CY',
	en: 'US AU CA GB HK IE IN NZ SG ZA',
	es: 'ES AR CL CO MX PE US UY',
	et: 'EE',
	fi: 'FI',
	fr: 'FR BE CA CH LU',
	he: 'IL',
	hi: 'IN',
	hr: 'HR BA',
	hu: 'HU',
	id: 'ID',
	it: 'IT CH',
	ja: 'JP',
	ko: 'KR',
	lt: 'LT',
	lv: 'LV',
	ms: 'MY',
	nb: 'NO',
	nl: 'NL BE',
	no: 'NO',
	pl: 'PL',
	pt: 'BR PT',
	ro: 'RO MD',
	ru: 'RU',
	sk: 'SK',
	sl: 'SI',
	sr: 'RS',
	sv: 'SE FI',
	tr: 'TR',
	uk: 'UA',
	zh: 'CN HK SG TW'
};

interface Facts {
	marks: string;
	twos?: true;
	dates: string[];
	months: string[][];
	halves?: string;
	dotted?: true;
}

const plain = (s = '') =>
	s
		.replace(/[\u200e\u200f\u061c]/g, '')
		.replace(/\s/g, ' ')
		.replace(/’/g, "'");
const name = (s = '') => plain(s).toLowerCase().replace(/\.$/, '');

function factsOf(tag: string): Facts {
	const number = (o: Intl.NumberFormatOptions) =>
		new Intl.NumberFormat(tag, {
			...o,
			numberingSystem: 'latn'
		}).formatToParts(12345678.5);
	const [amount, money] = [
		number({}),
		number({ style: 'currency', currency: 'EUR' })
	];
	const mark = (parts: Intl.NumberFormatPart[], type: string) =>
		plain(parts.find((p) => p.type === type)?.value);
	const decimal = mark(amount, 'decimal');
	const groups = [mark(amount, 'group'), mark(money, 'group')];
	const date = (o: Intl.DateTimeFormatOptions, at = Date.UTC(2024, 2, 25)) =>
		new Intl.DateTimeFormat(tag, {
			calendar: 'gregory',
			numberingSystem: 'latn',
			timeZone: 'UTC',
			...o
		}).formatToParts(at);
	const STYLES: Intl.DateTimeFormatOptions[] = [
		{ dateStyle: 'long' },
		{ dateStyle: 'medium' },
		{ year: 'numeric', month: 'long', day: 'numeric' },
		{ year: 'numeric', month: 'short', day: 'numeric' }
	];
	/** Writes a date's shape: `d.m.y`, `d. M y` with M a month's name. */
	const shape = (parts: Intl.DateTimeFormatPart[]) =>
		parts
			.map((p) => {
				if (p.type === 'literal') return plain(p.value);
				if (p.type === 'month')
					return /\d/.test(p.value) ? p.value.replace(/\d+/, '{m}') : '{M}';
				return p.type === 'year' ? '{y}' : '{d}';
			})
			.join('')
			.trim();
	const months = Array.from({ length: 12 }, (_, m) => {
		const at = Date.UTC(2024, m, 25);
		const names = [
			...STYLES,
			{ month: 'long' } as const,
			{ month: 'short' } as const
		].map((o) => name(date(o, at).find((p) => p.type === 'month')?.value));
		return [...new Set(names)].filter((n) => /\p{L}/u.test(n));
	});
	const clock = (hour: number) =>
		new Intl.DateTimeFormat(tag, {
			hour: 'numeric',
			minute: '2-digit',
			timeZone: 'UTC',
			numberingSystem: 'latn'
		}).formatToParts(Date.UTC(2024, 0, 1, hour));
	const half = (hour: number) =>
		plain(clock(hour).find((p) => p.type === 'dayPeriod')?.value).toLowerCase();
	return {
		marks: decimal + [...new Set(groups)].filter((g) => g !== decimal).join(''),
		...(amount.filter((p) => p.type === 'integer')[1].value.length === 2 && {
			twos: true as const
		}),
		dates: [
			...new Set(
				[
					{ year: 'numeric', month: 'numeric', day: 'numeric' } as const,
					...STYLES
				].map((o) => shape(date(o)))
			)
		],
		months,
		...(half(9) && { halves: `${half(9)}/${half(21)}` }),
		...(clock(9).some((p) => p.type === 'literal' && p.value === '.') && {
			dotted: true as const
		})
	};
}

const out: Record<
	string,
	Partial<Omit<Facts, 'months'>> & { months?: string }
> = {};
for (const [language, regions] of Object.entries(TAGS)) {
	const [first, ...rest] = regions.split(' ');
	const { months: first12, ...own } = factsOf(`${language}-${first}`);
	// The names of all its regions: `Sept` and `Sep` are both read in English.
	const all = rest.map((region) => factsOf(`${language}-${region}`).months);
	const months = first12
		.map((names, m) =>
			[...new Set([...names, ...all.flatMap((a) => a[m])])].join('/')
		)
		.join(' ');
	out[language] = { ...own, ...(/\p{L}/u.test(months) && { months }) };
	out[`${language}-${first}`] = {};
	for (const region of rest) {
		const theirs: Partial<Facts> = factsOf(`${language}-${region}`);
		delete theirs.months;
		const keys = [
			...new Set([...Object.keys(own), ...Object.keys(theirs)])
		] as (keyof typeof own)[];
		// Only what the region writes otherwise; one it doesn't have is written out as undefined.
		out[`${language}-${region}`] = Object.fromEntries(
			keys
				.filter((k) => JSON.stringify(own[k]) !== JSON.stringify(theirs[k]))
				.map((k) => [k, theirs[k] ?? null])
		);
	}
}
const file = 'packages/core/src/infer/values/source-locales.ts';
writeFileSync(
	file,
	`// What the locales a file can be stated in write. Written by \`node scripts/source-locales.ts\`: change that, not this.

/** Holds what a locale writes; a region's entry holds only what differs from its language's, null for what it lacks. */
export interface LocaleFacts {
	/** Holds the mark before the decimals, then each that groups thousands. */
	marks: string;
	/** Says it groups by twos past the last three digits. */
	twos?: true | null;
	/** Lists the ways it writes a date: {y}, {m} and {d} are digits, {M} is the month's name. */
	dates: string[];
	/** Holds the months' names, a month after another, the forms of one apart by a slash; unset where it writes digits. */
	months?: string;
	/** Holds what it writes for the two halves of the day, on a 12-hour clock. */
	halves?: string | null;
	/** Says it writes a dot between the hour and the minute. */
	dotted?: true | null;
}

export const SOURCE_LOCALE_FACTS: Readonly<Record<string, Partial<LocaleFacts>>> = ${JSON.stringify(out, null, '\t')};
`
);
execSync(`npx rsvelte format ${file}`);
