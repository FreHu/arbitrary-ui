// Links values that conventionally lead somewhere: coordinates to a map, a bare domain to its site,
// phone numbers to a call, a value to the address a `link` option's formula gives; addresses written
// without scheme and query.
import type { CompileOptions } from '../formula/compile';
import { compileLink } from '../formula/link';
import {
	finiteNumber,
	hasScheme,
	isPlainObject,
	numberOfText
} from '../guards';
import { keyWords } from '../keys';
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

/** Caps a path a link may name, as localPath does. */
const MAX_PATH = 1024;

/**
 * Checks the address a link formula gave: an http(s) address, or a path in the opened folder, from the
 * data file's folder or from the folder's root (`/src/app.ts`), with `#L12` to name a line. Any other
 * scheme (`javascript:`, `file:`), a `//host` or a Windows path gets no link. The title names the site, or
 * with `whole` the whole address.
 */
export function linkTo(
	address: string | undefined,
	whole = false
): { href: string; title: string } | undefined {
	if (!address) return undefined;
	if (hasScheme(address)) {
		let u: URL;
		try {
			u = new URL(address);
		} catch {
			return undefined;
		}
		if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
		return {
			href: u.href,
			title: t('value.openLink', { host: whole ? u.href : u.host })
		};
	}
	if (address.length > MAX_PATH || /^\/\/|[\n\\]/.test(address))
		return undefined;
	const path = address.replace(/^\.\//, '');
	let file: string;
	try {
		file = decodeURIComponent(path.replace(/^\//, ''));
	} catch {
		return undefined;
	}
	return file
		? { href: path, title: t('common.openFile', { file }) }
		: undefined;
}

/**
 * Gives the fields a link formula reads for a value: its item's, or, for a value in a list or alone,
 * the value under its own key.
 */
export function linkItem(
	parent: unknown,
	key: string | undefined,
	value: unknown
): Record<string, unknown> {
	if (isPlainObject(parent)) return parent;
	return key === undefined ? {} : { [key]: value };
}

/**
 * Builds the link a `link` option's formula makes for an item (linkItem): the formula reads its fields
 * as written. Undefined when the formula can't run, a value it needs is empty, or it gives no address
 * linkTo takes. `clock` is the formula's (formulaClock).
 */
export function linkFor(
	formula: string,
	item: Record<string, unknown>,
	clock?: CompileOptions
): { href: string; title: string } | undefined {
	const f = compileLink(formula, clock);
	if ('error' in f) return undefined;
	// A field the `mask` option bulleted would only lead to a wrong address.
	if (
		f.reads.some((r) => {
			const v = item[r];
			return typeof v === 'string' && v.includes('•');
		})
	)
		return undefined;
	const address = f.run(item);
	// One the formula built can hold any of the item's values: the reader sees them before a click.
	return linkTo(address, !Object.values(item).includes(address));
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
		return out;
	} catch {
		return s;
	}
}
