// Units a key ends in (`weightKg`, `distance_km`, `tempC`), as the units Intl can format.

const UNITS: Record<string, string> = {
	kg: 'kilogram',
	kilos: 'kilogram',
	kilograms: 'kilogram',
	g: 'gram',
	grams: 'gram',
	lb: 'pound',
	lbs: 'pound',
	pounds: 'pound',
	oz: 'ounce',
	ounces: 'ounce',
	km: 'kilometer',
	kilometers: 'kilometer',
	kilometres: 'kilometer',
	m: 'meter',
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
	c: 'celsius',
	celsius: 'celsius',
	f: 'fahrenheit',
	fahrenheit: 'fahrenheit',
	l: 'liter',
	liters: 'liter',
	litres: 'liter',
	ml: 'milliliter',
	milliliters: 'milliliter',
	gal: 'gallon',
	gallons: 'gallon',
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

/**
 * The unit a key's last word names. A one-letter unit (`m`, `g`, `c`) counts only as a suffix,
 * `distanceM` and not `m`, where it is as likely a coefficient or a minute.
 */
export function unitOf(words: string[]): string | undefined {
	const last = words.at(-1);
	if (!last || words.length < 2) return undefined;
	return UNITS[last];
}
