import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi
} from 'vitest';
import {
	ACME,
	signedKey,
	testSigner,
	type TestSigner
} from '@arbitrary-ui/core/license/key-testing';
import { SITE } from '@arbitrary-ui/core/site';
import { License } from './license.svelte.ts';

let signer: TestSigner;
let acmeKey: string;
beforeAll(async () => {
	signer = await testSigner();
	acmeKey = await signedKey(
		{ ...ACME, expires: '2999-12-31' },
		signer.pair.privateKey
	);
});

/** Keeps what the page keeps between visits, in memory. */
const kept = new Map<string, string>();
beforeAll(() => {
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => kept.get(k) ?? null,
		setItem: (k: string, v: string) => void kept.set(k, v),
		removeItem: (k: string) => void kept.delete(k)
	});
	vi.stubGlobal('location', { origin: 'http://localhost' });
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => kept.clear());

/** Answers the key file's request with `body`, as a static host would. */
const serving =
	(body: string, type = 'text/plain'): typeof fetch =>
	() =>
		Promise.resolve(new Response(body, { headers: { 'content-type': type } }));
const nothing: typeof fetch = () =>
	Promise.resolve(new Response('', { status: 404 }));

describe('the web app’s license', () => {
	it('checks a pasted key, and keeps it for the next visit', async () => {
		const license = new License(signer.publicKey);
		await license.start(nothing);
		expect(license.checked).toBe(true);
		expect(license.licensee).toBeUndefined();

		await license.setTyped(`\n  ${acmeKey}  \n`);
		expect(license.check?.valid).toBe(true);
		expect(license.licensee).toBe('Acme Inc.');

		const next = new License(signer.publicKey);
		await next.start(nothing);
		expect(next.licensee).toBe('Acme Inc.');
	});

	it('takes the key from the file beside a self-hosted copy, and says so', async () => {
		const license = new License(signer.publicKey);
		await license.start(serving(`${acmeKey}\n`));
		expect(license.licensee).toBe('Acme Inc.');
		expect(license.fromFile).toBe(true);
	});

	it('lets a pasted key win over the file, and falls back to it when cleared', async () => {
		const license = new License(signer.publicKey);
		await license.start(serving(acmeKey));
		await license.setTyped('not a key');
		expect(license.check).toEqual({ valid: false, reason: 'malformed' });
		expect(license.fromFile).toBe(false);
		await license.setTyped('');
		expect(license.licensee).toBe('Acme Inc.');
	});

	it('ignores a host that answers every path with the app’s page', async () => {
		const license = new License(signer.publicKey);
		await license.start(
			serving('<!doctype html><title>App</title>', 'text/html')
		);
		expect(license.checked).toBe(true);
		expect(license.check).toBeUndefined();
	});

	it('asks the public site for no key file, and counts as not self-hosted there', async () => {
		vi.stubGlobal('location', { origin: SITE.replace(/\/$/, '') });
		try {
			let asked = 0;
			const license = new License(signer.publicKey);
			await license.start((input, init) => {
				asked++;
				return serving(acmeKey)(input, init);
			});
			expect(asked).toBe(0);
			expect(license.selfHosted).toBe(false);
			expect(license.licensee).toBeUndefined();
		} finally {
			vi.stubGlobal('location', { origin: 'http://localhost' });
		}
	});

	it('counts any other host as a self-hosted copy', async () => {
		const license = new License(signer.publicKey);
		await license.start(nothing);
		expect(license.selfHosted).toBe(true);
	});

	it('works without a key when the file can’t be fetched at all', async () => {
		const license = new License(signer.publicKey);
		await license.start(() => Promise.reject(new TypeError('offline')));
		expect(license.checked).toBe(true);
		expect(license.licensee).toBeUndefined();
	});
});
