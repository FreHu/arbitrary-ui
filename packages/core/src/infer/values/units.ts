// Reads the units a key ends in (`weightKg`, `distance_km`, `tempC`), as the units Intl can format.
import { numberFormat } from '../../i18n/intl';
import { own } from '../record';

/** Holds the unit each word a name ends in states: as Intl calls it, else its symbol (SYMBOLS). */
const UNITS: Record<string, string> = {
	kg: 'kilogram',
	kilos: 'kilogram',
	kilograms: 'kilogram',
	grams: 'gram',
	lb: 'pound',
	lbs: 'pound',
	pounds: 'pound',
	oz: 'ounce',
	ounces: 'ounce',
	km: 'kilometer',
	kilometers: 'kilometer',
	kilometres: 'kilometer',
	meters: 'meter',
	metres: 'meter',
	cm: 'centimeter',
	centimeters: 'centimeter',
	mm: 'millimeter',
	millimeters: 'millimeter',
	mi: 'mile',
	miles: 'mile',
	ft: 'foot',
	feet: 'foot',
	inches: 'inch',
	yd: 'yard',
	yards: 'yard',
	celsius: 'celsius',
	fahrenheit: 'fahrenheit',
	liters: 'liter',
	litres: 'liter',
	ml: 'milliliter',
	milliliters: 'milliliter',
	kmh: 'kilometer-per-hour',
	kph: 'kilometer-per-hour',
	mph: 'mile-per-hour',
	mps: 'meter-per-second',
	ha: 'hectare',
	hectares: 'hectare',
	acres: 'acre',
	deg: 'degree',
	degrees: 'degree',
	mg: 'mg',
	milligrams: 'mg',
	mcg: 'µg',
	'\u00b5g': 'µg',
	'\u03bcg': 'µg',
	micrograms: 'µg',
	tonne: 't',
	tonnes: 't',
	nanometers: 'nm',
	'\u00b5m': 'µm',
	'\u03bcm': 'µm',
	micrometers: 'µm',
	microns: 'µm',
	decimeters: 'dm',
	'mm²': 'mm²',
	mm2: 'mm²',
	'cm²': 'cm²',
	cm2: 'cm²',
	'm²': 'm²',
	sqm: 'm²',
	'km²': 'km²',
	km2: 'km²',
	sqkm: 'km²',
	'cm³': 'cm³',
	cm3: 'cm³',
	'm³': 'm³',
	centiliters: 'cl',
	deciliters: 'dl',
	hz: 'Hz',
	hertz: 'Hz',
	khz: 'kHz',
	mhz: 'MHz',
	ghz: 'GHz',
	kelvin: 'K',
	kelvins: 'K'
};

/** Lists the units Intl doesn't format: they show by their symbol after the number. */
const SYMBOLS: ReadonlySet<string> = new Set([
	...['mg', 'µg', 't', 'nm', 'µm', 'dm', 'mm²', 'cm²', 'm²', 'km²'],
	...['cm³', 'm³', 'cl', 'dl', 'Hz', 'kHz', 'MHz', 'GHz', 'K']
]);

const MASS = [
	'weight',
	'mass',
	'protein',
	'fat',
	'carbs',
	'carbohydrates',
	'sugar',
	'sugars',
	'fiber',
	'fibre',
	'salt'
];
const LENGTH = [
	'distance',
	'height',
	'elevation',
	'altitude',
	'length',
	'width',
	'depth',
	'radius'
];
const TEMPERATURE = ['temp', 'temperature'];
const VOLUME = ['volume', 'capacity', 'fuel', 'water'];

const AREA = ['area', 'surface', 'floor', 'space', 'plot', 'land'];

/**
 * Lists short units, each only after a word for what it measures: `weightG` but not `colorG` (a
 * channel), `elevationM` but not `populationM` (millions) or `delayM` (minutes), `area_m2` but not `churn_m2` (month two).
 */
const ONE_LETTER: Record<string, [unit: string, after: Set<string>]> = {
	g: ['gram', new Set(MASS)],
	m: ['meter', new Set(LENGTH)],
	c: ['celsius', new Set(TEMPERATURE)],
	f: ['fahrenheit', new Set(TEMPERATURE)],
	l: ['liter', new Set(VOLUME)],
	k: ['K', new Set(TEMPERATURE)],
	t: ['t', new Set(['weight', 'mass', 'cargo', 'payload', 'tonnage'])],
	m2: ['m²', new Set(AREA)],
	m3: ['m³', new Set([...VOLUME, 'gas', 'consumption'])]
};

/**
 * A gallon is US or imperial, which only the key can say. Intl's `gallon` is the US one ("US gal"
 * in en-GB) and it has no imperial gallon.
 */
const GALLONS: Record<string, Unit> = {
	us: { intl: 'gallon' },
	uk: { label: 'imp gal' },
	imp: { label: 'imp gal' },
	imperial: { label: 'imp gal' }
};

const INTL = new Set([
	...Object.values(UNITS).filter((u) => !SYMBOLS.has(u)),
	'gallon'
]);

/** Holds a word a name can end in for each unit. */
const WORDS = new Map(
	Object.entries(UNITS)
		.reverse()
		.map(([word, unit]) => [unit, word])
);

/** Gives a word that names a unit at the end of a name: `kg` for `kilogram`; undefined for one no name states. */
export const wordOfUnit = (unit: string): string | undefined => WORDS.get(unit);

const asUnit = (unit: string): Unit =>
	SYMBOLS.has(unit) ? { label: unit } : { intl: unit };

/** Writes a unit for a message: `kg` for Intl's `kilogram`, any other as it is named. */
export const unitLabel = (unit: string): string =>
	INTL.has(unit)
		? numberFormat(undefined, { style: 'unit', unit, unitDisplay: 'short' })
				.formatToParts(1)
				.find((p) => p.type === 'unit')!.value
		: unit;

/** Describes a unit Intl formats, or a label shown as written after the number. */
export type Unit = { intl: string } | { label: string };

/**
 * Finds the unit a key's last word names, as a suffix: `weightKg`, not `kg` alone. A one-letter unit
 * needs a word for its dimension before it (ONE_LETTER); a gallon that doesn't say which shows
 * as written.
 */
export function unitOf(words: readonly string[]): Unit | undefined {
	const last = words.at(-1);
	if (!last || words.length < 2) return undefined;
	if (last === 'gal' || last === 'gallons') {
		return own(GALLONS, words.at(-2)!) ?? { label: 'gal' };
	}
	const one = own(ONE_LETTER, last);
	if (one) return words.some((w) => one[1].has(w)) ? asUnit(one[0]) : undefined;
	const unit = own(UNITS, last);
	return unit === undefined ? undefined : asUnit(unit);
}
