// Reads IP addresses, IPv4 and IPv6 as one type, and ranges of them (`10.0.0.0/8`): what is one, and how two compare.
// The one place that tells an address from a number, a version, a clock or a MAC address.
import { order } from '../guards';

const BYTE = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
/** Matches IPv4: four numbers up to 255, none with a zero before it, and a range's prefix. */
const IPV4 = new RegExp(
	`^(${BYTE})\\.(${BYTE})\\.(${BYTE})\\.(${BYTE})(?:/(3[0-2]|[12]?\\d))?$`
);
/** Matches what may be IPv6: its groups, a range's prefix, and the interface after `%` (`fe80::1%eth0`). */
const IPV6 =
	/^([\da-f:]*:[\da-f:.]*)(?:%([\w.-]{1,32}))?(?:\/(12[0-8]|1[01]\d|[1-9]?\d))?$/i;
const GROUP = /^[\da-f]{1,4}$/i;
/** Matches eight pairs of hexadecimal digits: a hardware address (EUI-64), as a MAC address is six. */
const PAIRS = /^(?:[\da-f]{2}:){7}[\da-f]{2}$/i;

/** Holds the length of the longest address written, with its interface and prefix. */
const LONGEST = 82;

/** Tells by the first character, the length and a dot or colon whether a text can be an address: most text ends here. */
function mayBe(s: string): boolean {
	if (s.length < 2 || s.length > LONGEST) return false;
	const c = s.charCodeAt(0);
	return (
		((c >= 48 && c <= 58) || (c >= 97 && c <= 102) || (c >= 65 && c <= 70))
		&& (s.includes('.') || s.includes(':'))
	);
}

/** Gives the groups of 16 bits written between colons, an IPv4 address in the last place as two; undefined for no such list. */
function groupsOf(s: string): number[] | undefined {
	if (s === '') return [];
	const out: number[] = [];
	const parts = s.split(':');
	for (let i = 0; i < parts.length; i++) {
		const v4 = i === parts.length - 1 ? IPV4.exec(parts[i]) : null;
		if (v4 && v4[5] === undefined)
			out.push(
				Number(v4[1]) * 256 + Number(v4[2]),
				Number(v4[3]) * 256 + Number(v4[4])
			);
		else if (GROUP.test(parts[i])) out.push(parseInt(parts[i], 16));
		else return undefined;
	}
	return out;
}

/**
 * Gives a text to order an address by, the same for every way to write one address; undefined for a text that is
 * none. IPv4 comes before IPv6, among which an IPv4 address written inside one (`::ffff:192.0.2.1`) counts. A range
 * comes before the first address in it, a wider one first.
 */
export function addressKey(s: string): string | undefined {
	if (!mayBe(s)) return undefined;
	const v4 = IPV4.exec(s);
	if (v4)
		return `4${String.fromCharCode(
			Number(v4[1]) * 256 + Number(v4[2]),
			Number(v4[3]) * 256 + Number(v4[4]),
			Number(v4[5] ?? 32)
		)}`;
	const v6 = IPV6.exec(s);
	if (!v6) return undefined;
	const [before, after, ...more] = v6[1].split('::');
	if (more.length) return undefined;
	const first = groupsOf(before);
	const last = after === undefined ? [] : groupsOf(after);
	if (!first || !last) return undefined;
	const left = 8 - first.length - last.length;
	if (after === undefined ? left !== 0 : left < 1) return undefined;
	const zeros = new Array<number>(left).fill(0);
	return `6${String.fromCharCode(...first, ...zeros, ...last, Number(v6[3] ?? 128))}${v6[2] ?? ''}`;
}

/**
 * Tells whether a text is an IP address or a range of them, whatever its column is called. Not a hardware address of
 * eight pairs, nor names of letters alone (`dead::beef`), which a language may write so.
 */
export const isAddress = (s: string): boolean =>
	addressKey(s) !== undefined
	&& (s === '::' || (/\d/.test(s) && !PAIRS.test(s)));

/** Lists the last words of a name whose four numbers are no address: a version, a phone number, an object identifier. */
const NAMES_OTHER = new Set(
	'version versions ver revision rev release releases code firmware build driver software kernel patch oid phone tel mobile fax'.split(
		' '
	)
);
/** Lists the words that may come after those: `releaseNumber`, `firmwareId`. */
const SUFFIXES = new Set(['number', 'no', 'nr', 'num', 'id', 'name', 'tag']);

/** Tells whether a name, as its words, says its values are something else than addresses: `firmware`, `releaseNumber`. */
export function namesNoAddress(words: readonly string[]): boolean {
	const last = words.at(-1) ?? '';
	return (
		NAMES_OTHER.has(last)
		|| (SUFFIXES.has(last) && NAMES_OTHER.has(words.at(-2) ?? ''))
	);
}

/** Matches three numbers or more apart by dots, as versions are written: `1.2.3`, `120.0.6099.109`, `v2.0.1.4-rc1`. */
const DOTTED = /^v?\d+(?:\.\d+){2}/;

/** Tells whether a text is written as a version is, and is no address: beside `1.2.3.4`, it says that is a version too. */
export const isDottedVersion = (s: string): boolean =>
	DOTTED.test(s) && !isAddress(s);

/**
 * Orders two texts one of which is an address, before any other text; 0 for one address written in two ways.
 * Undefined where neither is.
 */
export function compareAddresses(a: string, b: string): number | undefined {
	if (!isAddress(a) && !isAddress(b)) return undefined;
	const x = addressKey(a);
	const y = addressKey(b);
	if (x === undefined || y === undefined)
		return Number(x === undefined) - Number(y === undefined);
	return order(x, y);
}
