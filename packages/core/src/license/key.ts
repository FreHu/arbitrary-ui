/**
 * Reads a license key and checks its signature, offline: no host makes a network request for it.
 *
 * A key is `aui1.<payload>.<signature>`, both parts base64url. The payload is JSON (`LicensePayload`);
 * the signature is Ed25519 over the ASCII text `aui1.<payload>`, so nothing needs to re-serialize
 * the JSON the same way to check it. `scripts/license-key.ts` issues keys.
 *
 * What a key changes is small on purpose: the badge shows the licensee's name instead of "Free", the
 * license notice stays away, and the brand options may change the line under exported pages
 * (`brandRule`). Nothing else depends on it.
 *
 * Imports nothing: `scripts/license-key.ts` loads it under plain Node.
 */
/**
 * Lists the raw Ed25519 public keys, base64url, that keys are checked against: a key counts when any
 * of them verifies it. `node scripts/license-key.ts keygen` adds one; each private key is kept outside
 * the repository.
 *
 * More than one is how a leaked private key gets replaced. A spare pair is made ahead of time and its
 * public key ships here beside the one in use, so every copy of the app already accepts the keys it
 * signs. After a leak, delete the leaked key's line, issue the customers' keys again with the spare,
 * and release: the leaked key's keys stop counting in every copy from that release on.
 */
export const LICENSE_PUBLIC_KEYS: readonly string[] = [
	'qaXBiygMunL85gtBHTAvlpPv31QLiDrcFx5nzekJ6H8', // made 2026-11
	'aJwxGE2BYkjfq61y9FCKix-nOIDeISLNe4DZbbHMaGw' // made 2026-11
];

export const KEY_PREFIX = 'aui1';

export const LICENSE_KINDS = ['company', 'embedded', 'white-label'] as const;
export type LicenseKind = (typeof LICENSE_KINDS)[number];

/** Holds what a key says, as issued. Dates are `YYYY-MM-DD`, read as whole UTC days. */
export interface LicensePayload {
	/** Holds the company's name as shown on the badge. */
	licensee: string;
	kind: LicenseKind;
	/** Names the one product an `embedded` or `white-label` agreement covers. */
	product?: string;
	issued: string;
	/** Holds the last day the key counts: the end of the paid year. */
	expires: string;
	/** Finds the sale the key came from. */
	id: string;
	/**
	 * Lists the hosts a page may show the `<arbitrary-ui>` tag on under this key: `acme.example`, or
	 * `*.acme.example` for its subdomains. Only the tag checks it (siteAllowed): it is the one host
	 * where a key sits in a public page. Unset: any host.
	 */
	sites?: string[];
}

/** Matches a host as `sites` names one: a name, or `*.` and a name for its subdomains. */
const SITE = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*$/;

export type LicenseCheck =
	| { valid: true; license: LicensePayload }
	| {
			valid: false;
			reason: 'malformed' | 'signature' | 'expired';
			/** Holds what an expired key said, for a host that names whose key ran out. */
			license?: LicensePayload;
	  };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Decodes base64url without padding; undefined for anything else. */
function fromBase64url(text: string): Uint8Array<ArrayBuffer> | undefined {
	if (!/^[A-Za-z0-9_-]*$/.test(text)) return undefined;
	const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
	try {
		const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
		return Uint8Array.from(binary, (c) => c.charCodeAt(0));
	} catch {
		return undefined;
	}
}

/** Gives the payload when every field is there with the right type, else undefined. */
function payloadOf(json: unknown): LicensePayload | undefined {
	if (typeof json !== 'object' || json === null) return undefined;
	const p = json as Record<string, unknown>;
	const text = (v: unknown) => typeof v === 'string' && v.trim() !== '';
	if (!text(p.licensee) || !text(p.id)) return undefined;
	if (!LICENSE_KINDS.includes(p.kind as LicenseKind)) return undefined;
	if (!DATE.test(String(p.issued)) || !DATE.test(String(p.expires)))
		return undefined;
	if (p.product !== undefined && !text(p.product)) return undefined;
	if (p.kind !== 'company' && p.product === undefined) return undefined;
	if (
		p.sites !== undefined
		&& !(
			Array.isArray(p.sites)
			&& p.sites.length > 0
			&& p.sites.every((s) => typeof s === 'string' && SITE.test(s))
		)
	)
		return undefined;
	return {
		licensee: (p.licensee as string).trim(),
		kind: p.kind as LicenseKind,
		...(p.product !== undefined && { product: (p.product as string).trim() }),
		issued: p.issued as string,
		expires: p.expires as string,
		id: p.id as string,
		...(p.sites !== undefined && { sites: p.sites as string[] })
	};
}

/** Lists the hosts a page on the reader's own machine has: always allowed, as are pages from disk. */
const OWN_MACHINE = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Tells whether a key's license reaches a page at `url`: any host when the key names no sites; else
 * a host it names, a subdomain of a `*.` one, the reader's own machine, or a page opened from disk.
 * Only the `<arbitrary-ui>` tag asks; the other hosts hold their key privately.
 */
export function siteAllowed(
	license: LicensePayload,
	url: { protocol: string; hostname: string }
): boolean {
	if (!license.sites) return true;
	if (url.protocol === 'file:') return true;
	const host = url.hostname.toLowerCase();
	if (OWN_MACHINE.includes(host)) return true;
	return license.sites.some((site) =>
		site.startsWith('*.') ? host.endsWith(site.slice(1)) : host === site
	);
}

/** Reads the payload's JSON into a payload, or undefined when it isn't one. */
function readPayload(bytes: Uint8Array): LicensePayload | undefined {
	try {
		return payloadOf(JSON.parse(new TextDecoder().decode(bytes)));
	} catch {
		return undefined;
	}
}

/** Checks an Ed25519 signature with Web Crypto; false for a key or signature it can't read. */
async function verifies(
	rawKey: Uint8Array<ArrayBuffer>,
	signature: Uint8Array<ArrayBuffer>,
	data: Uint8Array<ArrayBuffer>
): Promise<boolean> {
	try {
		const key = await crypto.subtle.importKey(
			'raw',
			rawKey,
			{ name: 'Ed25519' },
			false,
			['verify']
		);
		return await crypto.subtle.verify(
			{ name: 'Ed25519' },
			key,
			signature,
			data
		);
	} catch {
		return false;
	}
}

/** Tells whether any of `publicKeys` verifies the signature; a public key it can't read verifies nothing. */
async function signedByAny(
	publicKeys: readonly string[],
	signature: Uint8Array<ArrayBuffer>,
	data: Uint8Array<ArrayBuffer>
): Promise<boolean> {
	for (const publicKey of publicKeys) {
		const rawKey = fromBase64url(publicKey);
		if (rawKey && (await verifies(rawKey, signature, data))) return true;
	}
	return false;
}

/** Tells whether `day` (`YYYY-MM-DD`) has ended by `now`, in UTC. */
const isPast = (day: string, now: Date) =>
	now.getTime() >= Date.parse(`${day}T00:00:00Z`) + 24 * 60 * 60 * 1000;

/**
 * Checks a key as pasted: spaces and line breaks anywhere in it are ignored, since a key may arrive
 * wrapped in an email. `publicKeys` are raw 32-byte Ed25519 keys; specs pass their own.
 */
export async function checkLicenseKey(
	key: string,
	{
		now = new Date(),
		publicKeys = LICENSE_PUBLIC_KEYS
	}: { now?: Date; publicKeys?: readonly string[] } = {}
): Promise<LicenseCheck> {
	const parts = key.replace(/\s+/g, '').split('.');
	if (parts.length !== 3 || parts[0] !== KEY_PREFIX)
		return { valid: false, reason: 'malformed' };
	const [, encoded, sig] = parts;
	const payloadBytes = fromBase64url(encoded);
	const signature = fromBase64url(sig);
	if (!payloadBytes || !signature) return { valid: false, reason: 'malformed' };

	const license = readPayload(payloadBytes);
	if (!license) return { valid: false, reason: 'malformed' };
	// A payload that fails its signature is never shown: anyone can write any name into one.
	const signed = new TextEncoder().encode(`${KEY_PREFIX}.${encoded}`);
	if (!(await signedByAny(publicKeys, signature, signed)))
		return { valid: false, reason: 'signature' };
	if (isPast(license.expires, now))
		return { valid: false, reason: 'expired', license };
	return { valid: true, license };
}

/**
 * Says what the brand options (`--brand`, the tag's `brand` attribute, `mountViewer`'s `brand`) may
 * do under a key:
 *
 * - `fixed`: nothing; the line stays the product's own, "Made with Arbitrary UI · Free".
 * - `own-or-none`: the licensee's own line, or none (`company`, `white-label`).
 * - `own-beside`: the licensee's line beside Arbitrary UI's, which stays (`embedded`: its end users
 *   see the product under this license).
 */
export function brandRule(
	check: LicenseCheck | undefined
): 'fixed' | 'own-or-none' | 'own-beside' {
	if (!check?.valid) return 'fixed';
	return check.license.kind === 'embedded' ? 'own-beside' : 'own-or-none';
}

/** Credits who made what shows a document: a name, and where it links. */
export interface BrandText {
	text: string;
	link?: string;
}

/**
 * Applies `brandRule` to the brand line a host's options ask for: undefined is the product's own line,
 * `false` none. `ignored` says options were asked for that the key doesn't allow, for the host to warn.
 */
export function brandUnder(
	requested: BrandText | false | undefined,
	check: LicenseCheck | undefined
): { brand: BrandText | false | undefined; ignored: boolean } {
	if (requested === undefined) return { brand: undefined, ignored: false };
	const rule = brandRule(check);
	if (rule === 'own-or-none') return { brand: requested, ignored: false };
	if (rule === 'own-beside' && requested)
		return {
			brand: { ...requested, text: `${requested.text} · Arbitrary UI` },
			ignored: false
		};
	return { brand: undefined, ignored: true };
}

/** Gives the name the badge shows in place of "Free", or undefined without a valid key. */
export const licensedTo = (check: LicenseCheck | undefined) =>
	check?.valid ? check.license.licensee : undefined;
