import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLicenseKey } from '../../packages/core/src/license/key.ts';
import { signKey, withPublicKey } from '../license-key.ts';
import { repoRoot } from '../lib/run.ts';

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
				publicKeys: [raw],
				now: new Date('2027-01-01T00:00:00Z')
			})
		).toEqual({ valid: true, license: payload });
	});

	describe('withPublicKey', () => {
		const keyModule = join(repoRoot, 'packages/core/src/license/key.ts');
		const SPARE = 'B'.repeat(43);
		const LATER = 'C'.repeat(43);
		/** Finds the lines between the list's brackets. */
		const listed = (module: string) =>
			/LICENSE_PUBLIC_KEYS: [^=]*= \[\n([^\]]*)\n\];/
				.exec(module)![1]
				.split('\n');

		it('adds keys to key.ts’s list after the ones there, one to a line', () => {
			const module = readFileSync(keyModule, 'utf8');
			const before = listed(module);
			const once = withPublicKey(module, SPARE, new Date('2026-12-05'));
			const twice = withPublicKey(once!, LATER, new Date('2027-02-01'));
			expect(listed(twice!)).toEqual([
				...before.slice(0, -1),
				before[before.length - 1].replace("' //", "', //"),
				`\t'${SPARE}', // made 2026-12`,
				`\t'${LATER}' // made 2027-02`
			]);
		});

		it('gives nothing for a module without the list', () => {
			expect(
				withPublicKey("export const X = 'a';\n", SPARE, new Date())
			).toBeUndefined();
		});
	});
});
