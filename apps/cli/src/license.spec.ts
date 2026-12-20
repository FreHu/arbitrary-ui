import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	ACME,
	signedKey,
	testSigner
} from '@arbitrary-ui/core/license/key-testing';
import { TempFolder } from './files-testing';
import {
	brandUnderKey,
	LICENSE_KEY_ENV,
	licenseKeyFile,
	readLicenseKey
} from './license';

const signer = await testSigner();
const keyFor = (kind: (typeof ACME)['kind'], expires = '2999-12-31') =>
	signedKey(
		{
			...ACME,
			kind,
			expires,
			...(kind !== 'company' && { product: 'Inspector' })
		},
		signer.pair.privateKey
	);
const under = (brand: Parameters<typeof brandUnderKey>[0], key?: string) =>
	brandUnderKey(brand, key, [signer.publicKey]);
const ACME_LINE = { text: 'Acme Inspector', link: 'https://acme.example/' };

describe('the brand flags under a license key', () => {
	it('change nothing without a key, and say so', async () => {
		const { brand, licensee, warning } = await under(ACME_LINE);
		expect(brand).toBeUndefined();
		expect(licensee).toBeUndefined();
		expect(warning).toContain('need a valid license key');
		expect(warning).toContain(LICENSE_KEY_ENV);
		expect((await under(false)).brand).toBeUndefined();
	});

	it('say nothing when no flag is given', async () => {
		expect(await under(undefined)).toEqual({
			brand: undefined,
			licensee: undefined
		});
	});

	it('a company or white-label key lets them through: its own line or none', async () => {
		for (const kind of ['company', 'white-label'] as const) {
			const key = await keyFor(kind);
			expect(await under(ACME_LINE, key)).toEqual({
				brand: ACME_LINE,
				licensee: 'Acme Inc.'
			});
			expect((await under(false, key)).brand).toBe(false);
		}
	});

	it('an embedded key keeps Arbitrary UI beside its own name, and the line', async () => {
		const key = await keyFor('embedded');
		expect((await under(ACME_LINE, key)).brand).toEqual({
			...ACME_LINE,
			text: 'Acme Inspector · Arbitrary UI'
		});
		const off = await under(false, key);
		expect(off.brand).toBeUndefined();
		expect(off.warning).toContain('allows only part');
	});

	it('an expired key counts as none, and says it is expired', async () => {
		const { brand, warning } = await under(
			ACME_LINE,
			await keyFor('company', '2020-01-01')
		);
		expect(brand).toBeUndefined();
		expect(warning).toContain('expired');
	});
});

describe('the license key', () => {
	const folder = new TempFolder();

	it('comes from the environment variable, else the file in the config folder', async () => {
		folder.write({ 'arbitrary-ui/license-key': ' aui1.from-file \n' });
		const config = folder.dir;
		const env = { XDG_CONFIG_HOME: config, APPDATA: config };
		expect(licenseKeyFile(env, 'linux')).toBe(
			join(config, 'arbitrary-ui', 'license-key')
		);
		expect(licenseKeyFile(env, 'win32')).toBe(
			join(config, 'arbitrary-ui', 'license-key')
		);
		expect(await readLicenseKey(env)).toBe('aui1.from-file');
		expect(
			await readLicenseKey({ ...env, [LICENSE_KEY_ENV]: 'aui1.from-env' })
		).toBe('aui1.from-env');
		const none = join(config, 'none');
		expect(
			await readLicenseKey({ XDG_CONFIG_HOME: none, APPDATA: none })
		).toBeUndefined();
	});
});
