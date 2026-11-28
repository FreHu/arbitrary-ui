/**
 * Signs license keys for specs, with a key pair made per run: specs never need the real private key.
 * Signs as `scripts/license-key.ts` does, through Web Crypto, so it runs in Node and in Chromium.
 */
import type { LicensePayload } from './key';

export const toBase64url = (bytes: ArrayBuffer | Uint8Array) =>
	btoa(String.fromCharCode(...new Uint8Array(bytes)))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');

export const encodeText = (text: string) =>
	toBase64url(new TextEncoder().encode(text));

/** Holds a key pair for signing, and its public key as checkLicenseKey takes it. */
export interface TestSigner {
	pair: CryptoKeyPair;
	publicKey: string;
}

export async function testSigner(): Promise<TestSigner> {
	const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
		'sign',
		'verify'
	]);
	const publicKey = toBase64url(
		await crypto.subtle.exportKey('raw', pair.publicKey)
	);
	return { pair, publicKey };
}

/** Signs any payload, well-formed or not, over `aui1.<payload>`. */
export async function signedKey(
	payload: unknown,
	privateKey: CryptoKey
): Promise<string> {
	const signed = `aui1.${encodeText(JSON.stringify(payload))}`;
	const sig = await crypto.subtle.sign(
		{ name: 'Ed25519' },
		privateKey,
		new TextEncoder().encode(signed)
	);
	return `${signed}.${toBase64url(sig)}`;
}

/** Gives a company license for Acme, valid through 2027-11-30. */
export const ACME: LicensePayload = {
	licensee: 'Acme Inc.',
	kind: 'company',
	issued: '2026-12-01',
	expires: '2027-11-30',
	id: 'INV-0042'
};
