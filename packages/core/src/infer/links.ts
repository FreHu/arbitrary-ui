// Values that conventionally lead somewhere: coordinates to a map, a bare domain to its site,
// phone numbers to a call.
import { isPlainObject } from './guards';
import { keyWords } from './keys';
import { t } from '../i18n/language.svelte';

const LAT = new Set(['lat', 'latitude']);
const LNG = new Set(['lng', 'lon', 'long', 'longitude']);

/** A coordinate in units of 10⁻⁷, as Google Takeout's `latitudeE7`/`longitudeE7` write one. */
const E7 = /^e(\d{1,2})$/;

/** A key's coordinate word and the divisor its key states: `latitudeE7` → latitude, ×10⁷. */
function coordinateKey(words: string[]): {
	name: string;
	divide: number;
	prefix: string[];
} {
	const last = words.at(-1) ?? '';
	const scale = E7.exec(last);
	return {
		name: scale ? (words.at(-2) ?? '') : last,
		divide: scale ? 10 ** Number(scale[1]) : 1,
		prefix: words.slice(0, scale ? -2 : -1)
	};
}

const isCoordinateKey = (words: string[]) => {
	const { name } = coordinateKey(words);
	return LAT.has(name) || LNG.has(name);
};

/** What a coordinate's key divides its value by: 10⁷ for `latitudeE7`, 1 when it states none. */
export function coordinateDivisor(words: string[]): number {
	const key = isCoordinateKey(words) ? coordinateKey(words) : undefined;
	return key ? key.divide : 1;
}

const coordinate = (v: unknown, limit: number, divide = 1) => {
	const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
	if (typeof n !== 'number' || Math.abs(n) > limit * divide) return undefined;
	return n / divide;
};

/**
 * A latitude or longitude with its partner beside it (`lat`/`lng`, `startLat`/`startLon`):
 * both as an OpenStreetMap link. Google Takeout's E7 fields are read at their stated scale.
 */
export function mapLink(
	words: string[],
	v: unknown,
	parent: unknown
): { href: string; title: string } | undefined {
	const mine = coordinateKey(words);
	const isLat = LAT.has(mine.name);
	if ((!isLat && !LNG.has(mine.name)) || !isPlainObject(parent))
		return undefined;
	const partners = isLat ? LNG : LAT;
	const partner = Object.entries(parent).find(([k]) => {
		const w = coordinateKey(keyWords(k));
		return partners.has(w.name) && w.prefix.join(' ') === mine.prefix.join(' ');
	});
	const other = partner ? coordinateKey(keyWords(partner[0])) : undefined;
	const lat = isLat
		? coordinate(v, 90, mine.divide)
		: coordinate(partner?.[1], 90, other?.divide);
	const lng = isLat
		? coordinate(partner?.[1], 180, other?.divide)
		: coordinate(v, 180, mine.divide);
	if (lat === undefined || lng === undefined) return undefined;
	return {
		href: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`,
		title: t('value.openOnMap', { lat: String(lat), lng: String(lng) })
	};
}

const SITE_WORDS = new Set([
	'website',
	'site',
	'homepage',
	'url',
	'link',
	'domain',
	'web',
	'www'
]);
const DOMAIN =
	/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:[/?#]\S*)?$/i;

/** `example.com`, `www.example.com/about` under a website key: the site, over https. */
export function siteLink(words: string[], s: string): string | undefined {
	return words.some((w) => SITE_WORDS.has(w)) && DOMAIN.test(s)
		? `https://${s}`
		: undefined;
}

const PHONE_WORDS = new Set(['phone', 'tel', 'telephone', 'mobile', 'fax']);
const PHONE = /^\+?[\d\s().\-/]+$/;

/** `+420 777 123 456`, `(555) 010-9999` under a phone key, as a `tel:` link. */
export function telLink(
	words: string[],
	s: string
): { href: string } | undefined {
	if (!words.some((w) => PHONE_WORDS.has(w)) || !PHONE.test(s))
		return undefined;
	const digits = s.replace(/\D/g, '');
	if (digits.length < 6 || digits.length > 15) return undefined;
	return { href: `tel:${s.trim().startsWith('+') ? '+' : ''}${digits}` };
}
