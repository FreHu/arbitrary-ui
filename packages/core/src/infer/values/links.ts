// Links values that conventionally lead somewhere: coordinates to a map, a bare domain to its site,
// phone numbers to a call, a value to the page a `linkTemplate` option names; addresses shortened
// for a cell.
import {
	finiteNumber,
	hasScheme,
	isPlainObject,
	localPath,
	numberOfText
} from '../guards';
import { keyWords } from '../keys';
import { shorten } from '../shorten';
import { t } from '../../i18n/language.svelte';

const LAT = new Set(['lat', 'latitude']);
const LNG = new Set(['lng', 'lon', 'long', 'longitude']);

/** Matches a coordinate in units of 10⁻⁷, as Google Takeout's `latitudeE7`/`longitudeE7` write one. */
const E7 = /^e(\d{1,2})$/;

/** Finds a key's coordinate word and the divisor its key states: `latitudeE7` → latitude, ×10⁷. */
function coordinateKey(words: readonly string[]): {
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

const isCoordinateKey = (words: readonly string[]) => {
	const { name } = coordinateKey(words);
	return LAT.has(name) || LNG.has(name);
};

/** Tells what a coordinate's key divides its value by: 10⁷ for `latitudeE7`, 1 when it states none. */
export function coordinateDivisor(words: readonly string[]): number {
	const key = isCoordinateKey(words) ? coordinateKey(words) : undefined;
	return key ? key.divide : 1;
}

const coordinate = (v: unknown, limit: number, divide = 1) => {
	const n = finiteNumber(typeof v === 'string' ? numberOfText(v) : v);
	if (n === undefined || Math.abs(n) > limit * divide) return undefined;
	return n / divide;
};

/**
 * Links a latitude or longitude with its partner beside it (`lat`/`lng`, `startLat`/`startLon`):
 * both as an OpenStreetMap link. Google Takeout's E7 fields are read at their stated scale.
 */
export function mapLink(
	words: readonly string[],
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

/** Links `example.com`, `www.example.com/about` under a website key to the site, over https. */
export function siteLink(
	words: readonly string[],
	s: string
): string | undefined {
	return words.some((w) => SITE_WORDS.has(w)) && DOMAIN.test(s)
		? `https://${s}`
		: undefined;
}

const PHONE_WORDS = new Set(['phone', 'tel', 'telephone', 'mobile', 'fax']);
const PHONE = /^\+?[\d\s().\-/]+$/;

/** Links `+420 777 123 456`, `(555) 010-9999` under a phone key as a `tel:` link. */
export function telLink(
	words: readonly string[],
	s: string
): { href: string } | undefined {
	if (!words.some((w) => PHONE_WORDS.has(w)) || !PHONE.test(s))
		return undefined;
	const digits = s.replace(/\D/g, '');
	if (digits.length < 6 || digits.length > 15) return undefined;
	return { href: `tel:${s.trim().startsWith('+') ? '+' : ''}${digits}` };
}

/** Marks the token a `linkTemplate` option replaces with the value. */
const LINK_VALUE = '{value}';
/** Matches a template's own scheme, before the value goes in, so a value can't choose one. */
const LINK_SCHEME = /^https?:\/\//i;

/**
 * Decides whether a template is for a path beside the data (`{value}`, `docs/{value}.md`): no scheme, not from the
 * root. The host opens it as it opens a markdown link to a file.
 */
const isPathTemplate = (template: string) =>
	!hasScheme(template) && !/^[/\\]/.test(template);

/**
 * Decides whether a template can make a link of a value: an http(s) address or a path beside the data,
 * naming `{value}`, that parses. Options reach the viewer from hosts that skip parseAui, so
 * formatValue asks too.
 */
export function isLinkTemplate(template: unknown): template is string {
	if (typeof template !== 'string' || !template.includes(LINK_VALUE))
		return false;
	if (isPathTemplate(template))
		return localPath(template.replaceAll(LINK_VALUE, 'x')) !== undefined;
	if (!LINK_SCHEME.test(template)) return false;
	try {
		new URL(template.replaceAll(LINK_VALUE, 'x'));
		return true;
	} catch {
		return false;
	}
}

/**
 * Builds the link a `linkTemplate` option makes of a value: `{value}` is the value as written,
 * not as shown (1234, not 1,234), a number by its value (1.50 as 1.5), URL-encoded here. In an address it stays one path segment; in a path its slashes stay folders, and one that climbs
 * out with `..` gets no link. `shown` is what the value reads as (a `values` option's name), which a
 * path's tooltip names instead. Undefined for an empty value, a number that isn't finite, a
 * structure or a template that isn't one.
 */
export function linkFor(
	template: string,
	value: unknown,
	shown?: string
): { href: string; title: string } | undefined {
	const simple =
		typeof value === 'string'
		|| typeof value === 'bigint'
		|| (typeof value === 'number' && Number.isFinite(value));
	if (!simple || !isLinkTemplate(template)) return undefined;
	const raw = String(value);
	if (!raw) return undefined;
	if (isPathTemplate(template)) {
		const encoded = raw.split('/').map(encodeURIComponent).join('/');
		const href = localPath(template.replaceAll(LINK_VALUE, encoded));
		if (!href) return undefined;
		return {
			href,
			title: t('value.openFile', {
				file: template.replaceAll(LINK_VALUE, shown ?? raw)
			})
		};
	}
	const u = new URL(template.replaceAll(LINK_VALUE, encodeURIComponent(raw)));
	if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
	return {
		href: u.href,
		title: t('value.openLink', { host: u.host })
	};
}

/** Returns the site a link is on by its host and port, `shop.test:8080`; undefined for what isn't a URL with a host. */
export function siteOf(url: string | undefined): string | undefined {
	try {
		return new URL(url ?? '').host || undefined;
	} catch {
		return undefined;
	}
}

/**
 * Returns the address without its scheme and query; the fragment stays, as it can be all that tells two
 * apart (JSON-LD's `/#organization` and `/#website`). A user name before `@` goes too, so
 * `https://bank.example.com@evil.example` reads as the site it opens: `evil.example`.
 */
export function shortUrl(s: string): string {
	try {
		const u = new URL(s);
		const path = u.pathname === '/' && !u.hash ? '' : u.pathname;
		const out = u.host + path + (u.search ? '?…' : '') + u.hash;
		return shorten(out, 60);
	} catch {
		return s;
	}
}
