// Lists the units of measure `sourceUnit` can name beside times, percentages and bitrates: `"kg"`, `"°C"`. The option, the
// menu that sets it and the readers of names all take them from here. No imports: keys.ts reads this file.

/** Names what the units of a group measure, for the menu that offers them. */
export type MeasureKind =
	| 'weight'
	| 'length'
	| 'area'
	| 'volume'
	| 'speed'
	| 'frequency'
	| 'temperature';

/**
 * Holds, for each symbol the option takes: what it measures, the unit as unit-table.ts names it, the word a name that
 * ends in it has (units.ts), and its name for the option's description.
 */
const MEASURES = {
	µg: ['weight', 'µg', 'micrograms', 'micrograms'],
	mg: ['weight', 'mg', 'mg', 'milligrams'],
	g: ['weight', 'gram', 'grams', 'grams'],
	kg: ['weight', 'kilogram', 'kg', 'kilograms'],
	t: ['weight', 't', 'tonnes', 'metric tons'],
	oz: ['weight', 'ounce', 'oz', 'ounces'],
	lb: ['weight', 'pound', 'lb', 'pounds'],
	nm: ['length', 'nm', 'nanometers', 'nanometers'],
	µm: ['length', 'µm', 'micrometers', 'micrometers'],
	mm: ['length', 'millimeter', 'mm', 'millimeters'],
	cm: ['length', 'centimeter', 'cm', 'centimeters'],
	m: ['length', 'meter', 'meters', 'meters'],
	km: ['length', 'kilometer', 'km', 'kilometers'],
	in: ['length', 'inch', 'inches', 'inches'],
	ft: ['length', 'foot', 'ft', 'feet'],
	yd: ['length', 'yard', 'yd', 'yards'],
	mi: ['length', 'mile', 'mi', 'miles'],
	'mm²': ['area', 'mm²', 'mm²', 'square millimeters'],
	'cm²': ['area', 'cm²', 'cm²', 'square centimeters'],
	'm²': ['area', 'm²', 'm²', 'square meters'],
	ha: ['area', 'hectare', 'ha', 'hectares'],
	'km²': ['area', 'km²', 'km²', 'square kilometers'],
	ac: ['area', 'acre', 'acres', 'acres'],
	ml: ['volume', 'milliliter', 'ml', 'milliliters'],
	cl: ['volume', 'cl', 'centiliters', 'centiliters'],
	dl: ['volume', 'dl', 'deciliters', 'deciliters'],
	l: ['volume', 'liter', 'liters', 'liters'],
	'cm³': ['volume', 'cm³', 'cm³', 'cubic centimeters'],
	'm³': ['volume', 'm³', 'm³', 'cubic meters'],
	'm/s': ['speed', 'meter-per-second', 'mps', 'meters per second'],
	'km/h': ['speed', 'kilometer-per-hour', 'kmh', 'kilometers per hour'],
	mph: ['speed', 'mile-per-hour', 'mph', 'miles per hour'],
	Hz: ['frequency', 'Hz', 'hz', 'hertz'],
	kHz: ['frequency', 'kHz', 'khz', 'kilohertz'],
	MHz: ['frequency', 'MHz', 'mhz', 'megahertz'],
	GHz: ['frequency', 'GHz', 'ghz', 'gigahertz'],
	'°C': ['temperature', 'celsius', 'celsius', 'degrees Celsius'],
	'°F': ['temperature', 'fahrenheit', 'fahrenheit', 'degrees Fahrenheit'],
	K: ['temperature', 'K', 'kelvin', 'kelvins']
} as const satisfies Record<
	string,
	readonly [MeasureKind, unit: string, word: string, name: string]
>;

export type MeasureUnit = keyof typeof MEASURES;
export const MEASURE_UNITS = Object.keys(MEASURES) as readonly MeasureUnit[];

/** Tells whether a unit an option names is one of these, not a time, a percentage or a bitrate. */
export const isMeasure = (unit: string | undefined): unit is MeasureUnit =>
	unit !== undefined && Object.hasOwn(MEASURES, unit);

export const measureKind = (unit: MeasureUnit): MeasureKind =>
	MEASURES[unit][0];
/** Gives a unit's name in English, for the description of the option. */
export const measureName = (unit: MeasureUnit): string => MEASURES[unit][3];

/** Gives the unit an option states, as the table of sizes names it: `kilogram` for `kg`. */
export const statedUnitId = (unit: string): string =>
	isMeasure(unit) ? MEASURES[unit][1] : unit;

const SYMBOLS = new Map<string, MeasureUnit>(
	MEASURE_UNITS.map((u) => [MEASURES[u][1], u])
);
/** Gives the symbol the option has for a unit: `kg` for `kilogram`; undefined for one it can't name. */
export const measureOf = (unit: string): MeasureUnit | undefined =>
	SYMBOLS.get(unit);

const WORDS = new Map<string, readonly string[]>(
	MEASURE_UNITS.map((u) => [u, ['figure', MEASURES[u][2]]])
);
/** Gives the words a column reads by where an option states its unit, whatever its name says: those of a name that ends in it. */
export const measureWords = (
	unit: string | undefined
): readonly string[] | undefined =>
	unit === undefined ? undefined : WORDS.get(unit);
