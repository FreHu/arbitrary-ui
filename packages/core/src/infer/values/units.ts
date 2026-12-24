// Reads the units a key ends in (`weightKg`, `distance_km`, `tempC`), as the units Intl can format.
import { numberFormat } from '../../i18n/intl';
import { own } from '../record';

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
	degrees: 'degree'
};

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

/**
 * Lists one-letter units, each only after a word for what it measures: `weightG` but not `colorG` (a
 * channel), `elevationM` but not `populationM` (millions) or `delayM` (minutes).
 */
const ONE_LETTER: Record<string, [unit: string, after: Set<string>]> = {
	g: ['gram', new Set(MASS)],
	m: ['meter', new Set(LENGTH)],
	c: ['celsius', new Set(TEMPERATURE)],
	f: ['fahrenheit', new Set(TEMPERATURE)],
	l: ['liter', new Set(VOLUME)]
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

const INTL = new Set([...Object.values(UNITS), 'gallon']);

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
	if (one)
		return words.some((w) => one[1].has(w)) ? { intl: one[0] } : undefined;
	const intl = own(UNITS, last);
	return intl ? { intl } : undefined;
}
