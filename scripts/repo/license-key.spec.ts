import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { checkLicenseKey } from '../../packages/core/src/license/key.ts';
import { signKey } from '../license-key.ts';

describe('scripts/license-key.ts', () => {
	it('issues keys that checkLicenseKey accepts with the pair’s public key', async () => {
		const { publicKey, privateKey } = generateKeyPairSync('ed25519');
		const spki = publicKey.export({ type: 'spki', format: 'der' });
		const raw = spki.subarray(spki.length - 32).toString('base64url');
		const payload = {
			licensee: 'Acme Inc.',
			kind: 'embedded' as const,
			product: 'Acme Console',
			issued: '2026-12-01',
			expires: '2027-11-30',
			id: 'INV-0042'
		};
		const key = signKey(
			payload,
			privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
		);
		expect(
			await checkLicenseKey(key, {
				publicKey: raw,
				now: new Date('2027-01-01T00:00:00Z')
			})
		).toEqual({ valid: true, license: payload });
	});
});
