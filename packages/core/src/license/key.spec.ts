import { beforeAll, describe, expect, it } from 'vitest';
import {
	brandRule,
	brandUnder,
	siteAllowed,
	checkLicenseKey,
	LICENSE_PUBLIC_KEYS,
	licensedTo,
	type LicenseCheck,
	type LicensePayload
} from './key';
import {
	ACME as acme,
	encodeText as encode,
	signedKey,
	testSigner,
	type TestSigner
} from './key-testing';

let signer: TestSigner;
let publicKey: string;
beforeAll(async () => {
	signer = await testSigner();
	publicKey = signer.publicKey;
});

const keyFor = (payload: unknown, key = signer.pair.privateKey) =>
	signedKey(payload, key);

const during = { now: new Date('2027-06-01T12:00:00Z') };
const check = (key: string, now = during.now) =>
	checkLicenseKey(key, { now, publicKeys: [publicKey] });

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
		const other = await testSigner();
		expect(await check(await keyFor(acme, other.pair.privateKey))).toEqual({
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

	it('builds in public keys of 32 bytes each, and no key twice', () => {
		for (const key of LICENSE_PUBLIC_KEYS) expect(key).toMatch(/^[\w-]{43}$/);
		expect(new Set(LICENSE_PUBLIC_KEYS).size).toBe(LICENSE_PUBLIC_KEYS.length);
	});

	it('refuses every key while no public key is listed', async () => {
		expect(
			await checkLicenseKey(await keyFor(acme), {
				now: during.now,
				publicKeys: []
			})
		).toEqual({ valid: false, reason: 'signature' });
	});
});

describe('more than one public key', () => {
	it('accepts a key signed by any listed pair, the spare included', async () => {
		const spare = await testSigner();
		const publicKeys = [publicKey, spare.publicKey];
		for (const signing of [signer, spare])
			expect(
				await checkLicenseKey(await keyFor(acme, signing.pair.privateKey), {
					...during,
					publicKeys
				})
			).toEqual({ valid: true, license: acme });
	});

	it('refuses the keys of a pair taken off the list, and still accepts the spare’s', async () => {
		const spare = await testSigner();
		const publicKeys = [spare.publicKey];
		expect(
			await checkLicenseKey(await keyFor(acme), { ...during, publicKeys })
		).toEqual({ valid: false, reason: 'signature' });
		expect(
			(
				await checkLicenseKey(await keyFor(acme, spare.pair.privateKey), {
					...during,
					publicKeys
				})
			).valid
		).toBe(true);
	});

	it('skips a listed public key it can’t read', async () => {
		expect(
			(
				await checkLicenseKey(await keyFor(acme), {
					...during,
					publicKeys: ['not=base64url', 'AAAA', publicKey]
				})
			).valid
		).toBe(true);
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

	it('ignores brand options without a valid key, and says so', () => {
		const own = { text: 'Acme', link: 'https://acme.test' };
		expect(brandUnder(own, undefined)).toEqual({
			brand: undefined,
			ignored: true
		});
		expect(brandUnder(false, undefined)).toEqual({
			brand: undefined,
			ignored: true
		});
		expect(brandUnder(undefined, undefined)).toEqual({
			brand: undefined,
			ignored: false
		});
	});

	it('takes brand options as given under company and white-label keys', () => {
		const own = { text: 'Acme' };
		expect(brandUnder(own, valid('company')).brand).toEqual(own);
		expect(brandUnder(false, valid('white-label')).brand).toBe(false);
	});

	it('keeps Arbitrary UI beside an embedded key’s own name, and refuses to drop it', () => {
		expect(
			brandUnder({ text: 'Acme', link: 'https://acme.test' }, valid('embedded'))
		).toEqual({
			brand: { text: 'Acme · Arbitrary UI', link: 'https://acme.test' },
			ignored: false
		});
		expect(brandUnder(false, valid('embedded'))).toEqual({
			brand: undefined,
			ignored: true
		});
	});

	it('names the licensee only for a valid key', () => {
		expect(licensedTo(valid('company'))).toBe('Acme Inc.');
		expect(
			licensedTo({ valid: false, reason: 'expired', license: acme })
		).toBeUndefined();
	});
});

describe('the sites a key names', () => {
	const sited = { ...acme, sites: ['acme.example', '*.acme.test'] };
	const at = (url: string) => siteAllowed(sited, new URL(url));

	it('reads a key with sites, and refuses one whose sites are empty or not host names', async () => {
		expect(await check(await keyFor(sited))).toEqual({
			valid: true,
			license: sited
		});
		for (const sites of [[], ['https://acme.example'], [''], 'acme.example'])
			expect(await check(await keyFor({ ...acme, sites }))).toEqual({
				valid: false,
				reason: 'malformed'
			});
	});

	it('allows the hosts it names and the subdomains of a starred one, not the starred name itself', () => {
		expect(at('https://acme.example/console')).toBe(true);
		expect(at('https://app.acme.test/')).toBe(true);
		expect(at('https://a.b.acme.test/')).toBe(true);
		expect(at('https://acme.test/')).toBe(false);
		expect(at('https://www.acme.example/')).toBe(false);
		expect(at('https://evilacme.test/')).toBe(false);
		expect(at('https://globex.example/')).toBe(false);
	});

	it("allows the reader's own machine and pages opened from disk, and any host without sites", () => {
		expect(at('http://localhost:5173/')).toBe(true);
		expect(at('http://127.0.0.1/')).toBe(true);
		expect(at('http://[::1]:8080/')).toBe(true);
		expect(at('file:///C:/reports/orders.html')).toBe(true);
		expect(siteAllowed(acme, new URL('https://globex.example/'))).toBe(true);
	});
});
