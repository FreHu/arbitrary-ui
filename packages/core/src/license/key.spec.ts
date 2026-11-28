import { beforeAll, describe, expect, it } from 'vitest';
import {
	brandRule,
	checkLicenseKey,
	LICENSE_PUBLIC_KEY,
	licensedTo,
	type LicenseCheck,
	type LicensePayload
} from './key';

const b64 = (bytes: ArrayBuffer | Uint8Array) =>
	btoa(String.fromCharCode(...new Uint8Array(bytes)))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
const encode = (text: string) => b64(new TextEncoder().encode(text));

// A key pair made for each run: specs never need the real private key.
let pair: CryptoKeyPair;
let publicKey: string;
beforeAll(async () => {
	pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
		'sign',
		'verify'
	]);
	publicKey = b64(await crypto.subtle.exportKey('raw', pair.publicKey));
});

/** Signs a payload as scripts/license-key.ts does: over `aui1.<payload>`. */
async function keyFor(payload: unknown, key = pair.privateKey) {
	const signed = `aui1.${encode(JSON.stringify(payload))}`;
	const sig = await crypto.subtle.sign(
		{ name: 'Ed25519' },
		key,
		new TextEncoder().encode(signed)
	);
	return `${signed}.${b64(sig)}`;
}

const acme: LicensePayload = {
	licensee: 'Acme Inc.',
	kind: 'company',
	issued: '2026-12-01',
	expires: '2027-11-30',
	id: 'INV-0042'
};
const during = { now: new Date('2027-06-01T12:00:00Z') };
const check = (key: string, now = during.now) =>
	checkLicenseKey(key, { now, publicKey });

describe('checkLicenseKey', () => {
	it('accepts a key signed by the pair, and gives what it says', async () => {
		expect(await check(await keyFor(acme))).toEqual({
			valid: true,
			license: acme
		});
	});

	it('accepts a key wrapped over lines or indented, as an email may bring it', async () => {
		const key = await keyFor(acme);
		const wrapped = `  ${key.slice(0, 30)}\n${key.slice(30, 70)}\r\n  ${key.slice(70)}\n`;
		expect((await check(wrapped)).valid).toBe(true);
	});

	it('refuses a payload changed after signing, and never shows its name', async () => {
		const [prefix, , sig] = (await keyFor(acme)).split('.');
		const forged = `${prefix}.${encode(JSON.stringify({ ...acme, licensee: 'Globex' }))}.${sig}`;
		expect(await check(forged)).toEqual({ valid: false, reason: 'signature' });
	});

	it('refuses a changed signature', async () => {
		const key = await keyFor(acme);
		const last = key.at(-2) === 'A' ? 'B' : 'A';
		expect((await check(key.slice(0, -2) + last + key.at(-1))).valid).toBe(
			false
		);
	});

	it('refuses a key signed by another pair', async () => {
		const other = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
			'sign',
			'verify'
		]);
		expect(await check(await keyFor(acme, other.privateKey))).toEqual({
			valid: false,
			reason: 'signature'
		});
	});

	it('counts through the expiry day, in UTC, and reports whose key ran out after it', async () => {
		const key = await keyFor(acme);
		expect((await check(key, new Date('2027-11-30T23:59:59Z'))).valid).toBe(
			true
		);
		expect(await check(key, new Date('2027-12-01T00:00:00Z'))).toEqual({
			valid: false,
			reason: 'expired',
			license: acme
		});
	});

	it.each([
		['empty', ''],
		['another prefix', 'aui2.e30.AA'],
		['too few parts', 'aui1.e30'],
		['not base64url', 'aui1.e30=.AA'],
		['not JSON', `aui1.${encode('licensee')}.AA`]
	])('calls %s malformed', async (_, key) => {
		expect(await check(key)).toEqual({ valid: false, reason: 'malformed' });
	});

	it.each([
		['an unknown kind', { ...acme, kind: 'lifetime' }],
		['a blank licensee', { ...acme, licensee: '  ' }],
		['no id', { ...acme, id: undefined }],
		['a date not as YYYY-MM-DD', { ...acme, expires: '30.11.2027' }],
		['an embedded key naming no product', { ...acme, kind: 'embedded' }]
	])('calls a signed payload with %s malformed', async (_, payload) => {
		expect(await check(await keyFor(payload))).toEqual({
			valid: false,
			reason: 'malformed'
		});
	});

	it('refuses every key while no public key is built in', async () => {
		if (LICENSE_PUBLIC_KEY) return expect(LICENSE_PUBLIC_KEY).toHaveLength(43);
		expect(
			await checkLicenseKey(await keyFor(acme), { now: during.now })
		).toEqual({ valid: false, reason: 'signature' });
	});
});

describe('what a check allows', () => {
	const valid = (kind: LicensePayload['kind']): LicenseCheck => ({
		valid: true,
		license: { ...acme, kind, product: 'Acme Console' }
	});

	it('keeps the brand line fixed without a valid key', () => {
		expect(brandRule(undefined)).toBe('fixed');
		expect(brandRule({ valid: false, reason: 'expired', license: acme })).toBe(
			'fixed'
		);
	});

	it('lets company and white-label keys change or drop it, and embedded add beside it', () => {
		expect(brandRule(valid('company'))).toBe('own-or-none');
		expect(brandRule(valid('white-label'))).toBe('own-or-none');
		expect(brandRule(valid('embedded'))).toBe('own-beside');
	});

	it('names the licensee only for a valid key', () => {
		expect(licensedTo(valid('company'))).toBe('Acme Inc.');
		expect(
			licensedTo({ valid: false, reason: 'expired', license: acme })
		).toBeUndefined();
	});
});
