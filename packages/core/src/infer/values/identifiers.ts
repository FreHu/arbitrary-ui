// Shows long identifiers as people read them: IBANs and card numbers in groups, hashes short.

const group = (s: string, sizes: number[]) => {
	const out: string[] = [];
	let i = 0;
	for (const n of sizes) {
		if (i >= s.length) break;
		out.push(s.slice(i, i + n));
		i += n;
	}
	return out.join(' ');
};

/** Checks an IBAN by ISO 13616: with the country and check digits moved to the end, as a number, it leaves 1 mod 97. */
function validIban(s: string): boolean {
	if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
	const digits = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) =>
		String(c.charCodeAt(0) - 55)
	);
	let rest = 0;
	for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
	return rest === 1;
}

/** Checks the Luhn checksum every card number carries. */
function validLuhn(s: string): boolean {
	let sum = 0;
	for (let i = 0; i < s.length; i++) {
		let d = Number(s[s.length - 1 - i]);
		if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
		sum += d;
	}
	return sum % 10 === 0;
}

const CARD_WORDS = new Set(['card', 'pan', 'cc']);

/**
 * Groups an ID as `CZ65 0800 0000 1920 0014 5399` or `4111 1111 1111 1111`, when the key says so and the
 * checksum holds. American Express (15 digits, 34/37) groups 4-6-5.
 */
export function groupedId(
	words: readonly string[],
	s: string
): string | undefined {
	const compact = s.replace(/[\s-]/g, '');
	if (words.includes('iban'))
		return validIban(compact.toUpperCase())
			? group(compact.toUpperCase(), Array(9).fill(4))
			: undefined;
	if (!words.some((w) => CARD_WORDS.has(w))) return undefined;
	if (!/^\d{12,19}$/.test(compact) || !validLuhn(compact)) return undefined;
	return /^3[47]\d{13}$/.test(compact)
		? group(compact, [4, 6, 5])
		: group(compact, Array(5).fill(4));
}

const HASH_WORDS = new Set([
	'sha',
	'hash',
	'commit',
	'digest',
	'checksum',
	'md5',
	'revision',
	'rev'
]);
const HASH =
	/^(?:([a-z0-9-]+):)?([0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{64}|[0-9a-f]{128})$/i;

/** Matches Subresource Integrity, as npm locks and `<script integrity>` write it: `sha512-<base64>`. */
const INTEGRITY = /^(sha256|sha384|sha512)-([A-Za-z0-9+/]{40,}={0,2})$/;

/** Shortens `sha512-MGQsmw10ZyI+…` to `sha512 · MGQsmw10ZyI+`: recognizable, one line; the full value goes in the tooltip. */
export function shortIntegrity(s: string): string | undefined {
	const m = INTEGRITY.exec(s);
	return m ? `${m[1]} · ${m[2].slice(0, 12)}` : undefined;
}

const PATH = /^[^\s]*[\\/][^\s\\/]+$/;
/**
 * Caps how much of a path's file name a cut keeps, with its separator: room for a dataset's
 * `angular_leaf_spot_test.10.jpg` or a log's `orders-2026-11-30.ndjson` whole, while a name
 * longer still loses its start.
 */
const FILE_NAME_KEPT = 40;
const TOKEN = /^(?=.*\d)[\w.:+=~-]+$/;

/**
 * Tells how many characters to keep at the end of a value that's cut in the middle to fit: a path
 * keeps its file name, an ID (a GUID, a token) its last characters, where two of them differ as
 * often as at the start. Undefined for anything else, which is cut at the
 * end, or not at all: words, sentences, short values. `always` (an option asks for it): any value
 * longer than what it keeps.
 */
export function middleTail(s: string, always = false): number | undefined {
	const path = PATH.test(s);
	const tail = path
		? Math.min(
				s.length - Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\')),
				FILE_NAME_KEPT
			)
		: 6;
	if (always) return s.length > tail + 1 ? tail : undefined;
	if (s.length < 20) return undefined;
	return path || TOKEN.test(s) ? tail : undefined;
}

/**
 * Cuts a digest as tools show it: a 40-digit commit SHA to git's 7, others (`sha256:…`, as
 * Docker writes them) to 12. Under a key that names a hash; the full value goes in the tooltip.
 */
export function shortHash(
	words: readonly string[],
	s: string
): string | undefined {
	if (!words.some((w) => HASH_WORDS.has(w))) return undefined;
	const m = HASH.exec(s);
	if (!m) return undefined;
	const [, algorithm, hex] = m;
	if (!algorithm && hex.length === 40) return hex.slice(0, 7);
	return `${algorithm ? `${algorithm}:` : ''}${hex.slice(0, 12)}`;
}
