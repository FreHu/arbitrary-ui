// Values that conventionally lead somewhere: coordinates to a map, a bare domain to its site,
// phone numbers to a call.
import { isPlainObject } from './guards';
import { keyWords } from './keys';
import { t } from '../i18n/language.svelte';

const LAT = new Set(['lat', 'latitude']);
const LNG = new Set(['lng', 'lon', 'long', 'longitude']);

const coordinate = (v: unknown, limit: number) => {
	const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
	return typeof n === 'number' && Math.abs(n) <= limit ? n : undefined;
};

/**
 * A latitude or longitude with its partner beside it (`lat`/`lng`, `startLat`/`startLon`):
 * both as an OpenStreetMap link.
 */
export function mapLink(
	words: string[],
	v: unknown,
	parent: unknown
): { href: string; title: string } | undefined {
	const last = words.at(-1) ?? '';
	const isLat = LAT.has(last);
	if ((!isLat && !LNG.has(last)) || !isPlainObject(parent)) return undefined;
	const prefix = words.slice(0, -1).join(' ');
	const partners = isLat ? LNG : LAT;
	const other = Object.entries(parent).find(([k]) => {
		const w = keyWords(k);
		return partners.has(w.at(-1) ?? '') && w.slice(0, -1).join(' ') === prefix;
	})?.[1];
	const lat = coordinate(isLat ? v : other, 90);
	const lng = coordinate(isLat ? other : v, 180);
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
