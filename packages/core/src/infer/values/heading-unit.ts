// Reads the unit a heading states in brackets at its end: `Wait (ms)`, `Price [USD]`, `Temp (°C)`. It gives the word a
// name would end in (`wait_ms`), so everything that reads a unit from a name reads it from a heading too.
import { CURRENCY_CODES } from './numerals';

const CURRENCIES: ReadonlySet<string> = new Set(CURRENCY_CODES);

/** Holds the word for each unit whose spelling in capitals is something else: `(MS)` is a state, `(MM)` millions. */
const EXACT = new Map<string, string>([
	['ms', 'ms'],
	['ns', 'nanoseconds'],
	['us', 'microseconds'],
	['\u00b5s', 'microseconds'],
	['\u03bcs', 'microseconds'],
	['mm', 'mm'],
	['cm', 'cm'],
	['km', 'km'],
	['mi', 'mi'],
	['ft', 'ft'],
	['yd', 'yd'],
	['oz', 'oz'],
	['lb', 'lb'],
	['lbs', 'lbs'],
	['ha', 'ha'],
	['ml', 'ml'],
	['mL', 'ml'],
	['Mbps', 'mbps'],
	['Mbit/s', 'mbps'],
	['kbps', 'kbps'],
	['kbit/s', 'kbps'],
	['m/s', 'mps'],
	['%', 'percent'],
	['°C', 'celsius'],
	['ºC', 'celsius'],
	['℃', 'celsius'],
	['°F', 'fahrenheit'],
	['ºF', 'fahrenheit'],
	['℉', 'fahrenheit'],
	['°', 'degrees'],
	['mg', 'mg'],
	['mcg', 'mcg'],
	['\u00b5g', 'micrograms'],
	['\u03bcg', 'micrograms'],
	['nm', 'nanometers'],
	['\u00b5m', 'micrometers'],
	['\u03bcm', 'micrometers'],
	['dm', 'decimeters'],
	['mm2', 'mm²'],
	['mm²', 'mm²'],
	['cm2', 'cm²'],
	['cm²', 'cm²'],
	['m2', 'm²'],
	['m^2', 'm²'],
	['m²', 'm²'],
	['km2', 'km²'],
	['km²', 'km²'],
	['cm3', 'cm³'],
	['cm³', 'cm³'],
	['m3', 'm³'],
	['m^3', 'm³'],
	['m³', 'm³'],
	['cl', 'centiliters'],
	['cL', 'centiliters'],
	['dl', 'deciliters'],
	['dL', 'deciliters'],
	['Hz', 'hz'],
	['kHz', 'khz'],
	['MHz', 'mhz'],
	['GHz', 'ghz'],
	['€', 'eur'],
	['£', 'gbp']
]);

/** Lists the units that mean the same however they are capitalized. */
const ANY_CASE = new Map<string, string>(
	[
		...['kg', 'kilograms', 'grams', 'pounds', 'ounces'],
		...['kilometers', 'kilometres', 'meters', 'metres', 'centimeters'],
		...['millimeters', 'miles', 'feet', 'inches', 'yards', 'acres', 'hectares'],
		...['liters', 'litres', 'milliliters', 'mph', 'kmh', 'kph'],
		...['celsius', 'fahrenheit', 'degrees', 'percent', 'bytes'],
		...['milliseconds', 'microseconds', 'nanoseconds', 'seconds', 'secs'],
		...['minutes', 'mins', 'hours', 'hrs', 'days'],
		...['milligrams', 'micrograms', 'tonnes', 'tonne', 'sqm', 'sqkm'],
		...['micrometers', 'microns', 'nanometers', 'hertz', 'kelvin']
	].map((w) => [w, w] as const)
)
	.set('km/h', 'kmh')
	.set('msec', 'ms')
	.set('usec', 'usec');

/** Lists letters that are a unit only after a word that says what is measured, which the reader of a name checks. */
const AFTER_MEASURE = new Set(['m', 'l', 'L', 'C', 'F', 'K', 't']);

/** Matches a name after which `h` and `d` are times: elsewhere `(h)` may be a home match, `(d)` a draw. */
const TIMED =
	/(?:time|duration|elapsed|latency|timeout|interval|delay|wait|pause|period)$/i;
/** Matches a name after which a joined `(s)` is seconds, not the plural of `Item(s)` or `Period(s)`. */
const SECONDS = /(?:time|duration|elapsed|latency)$/i;

/** Splits a heading into its name and the word for the unit in its brackets; undefined where they hold no unit for certain. */
export function headingUnit(
	heading: string
): { name: string; word: string } | undefined {
	const close = heading.at(-1);
	if (close !== ')' && close !== ']') return undefined;
	const open = heading.lastIndexOf(close === ')' ? '(' : '[');
	const before = heading.slice(0, Math.max(0, open));
	const name = before.replace(/[\s_]+$/, '');
	if (!name) return undefined;
	const word = wordFor(
		heading.slice(open + 1, -1).trim(),
		name,
		close === ']' || before !== name
	);
	return word === undefined ? undefined : { name, word };
}

/** Gives the word for `unit`, written after `name`; `apart`: with a space or in square brackets, which no plural has. */
function wordFor(
	unit: string,
	name: string,
	apart: boolean
): string | undefined {
	const timed = TIMED.test(name);
	if (unit === 's') return apart || SECONDS.test(name) ? 'seconds' : undefined;
	if (unit === 'h' && timed) return 'hours';
	if (unit === 'd' && timed) return 'days';
	if (unit === 'g' && apart) return 'grams';
	if (unit === 'sec' || unit === 'hr') return unit;
	if (AFTER_MEASURE.has(unit)) return unit.toLowerCase();
	if (CURRENCIES.has(unit)) return unit.toLowerCase();
	return EXACT.get(unit) ?? ANY_CASE.get(unit.toLowerCase());
}

/** Holds the units a field called `unit` states with a letter or a word a heading's brackets leave in doubt. */
const ALONE = new Map<string, string>([
	['s', 'seconds'],
	['sec', 'seconds'],
	['second', 'seconds'],
	['min', 'minutes'],
	['minute', 'minutes'],
	['h', 'hours'],
	['hr', 'hours'],
	['hour', 'hours'],
	['d', 'days'],
	['day', 'days'],
	['millisecond', 'ms'],
	['g', 'grams'],
	['gram', 'grams'],
	['kilogram', 'kilograms'],
	['m', 'meters'],
	['meter', 'meters'],
	['metre', 'meters'],
	['l', 'liters'],
	['L', 'liters'],
	['liter', 'liters'],
	['litre', 'liters'],
	['C', 'celsius'],
	['K', 'kelvin'],
	['t', 'tonnes'],
	['milligram', 'milligrams'],
	['mg', 'mg'],
	['khz', 'khz'],
	['mhz', 'mhz'],
	['ghz', 'ghz'],
	['F', 'fahrenheit']
]);

/** Gives the word for a unit that stands alone, as in a field called `unit`; undefined for a text that is none for certain. */
export const unitWord = (text: string): string | undefined =>
	ALONE.get(text)
	?? EXACT.get(text)
	?? ALONE.get(text.length > 2 ? text.toLowerCase() : text)
	?? ANY_CASE.get(text.toLowerCase());
