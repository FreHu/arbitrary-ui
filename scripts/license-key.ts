/**
 * Makes the license signing key and issues license keys. `checkLicenseKey` in
 * packages/core/src/license/key.ts reads what this writes.
 *
 *   node scripts/license-key.ts keygen <private-key.pem>
 *       makes a new Ed25519 key pair: the private key into that file, which must be outside the
 *       repository, and the public key into packages/core/src/license/key.ts. Refuses to
 *       overwrite either file's key: every key issued under the old one would stop counting.
 *
 *   node scripts/license-key.ts issue <private-key.pem> --licensee "Acme Inc." --kind company \
 *       --expires 2027-11-30 [--product "Acme Console"] [--site acme.example --site "*.acme.example"]
 *       [--issued 2026-12-01] [--id INV-0042]
 *       prints a key. --product and --site are required for embedded and white-label; --site names
 *       the hosts the <arbitrary-ui> tag may run on under the key. --issued defaults to
 *       today, --id to a random one; give the invoice number so a key leads back to its sale.
 *
 * The private key never enters the repository, CI or a build: keys are issued on this machine.
 */
import {
	createPrivateKey,
	generateKeyPairSync,
	randomUUID,
	sign
} from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
	checkLicenseKey,
	KEY_PREFIX,
	LICENSE_KINDS,
	type LicenseKind,
	type LicensePayload
} from '../packages/core/src/license/key.ts';

const root = join(import.meta.dirname, '..');
const keyModule = join(root, 'packages/core/src/license/key.ts');
const PUBLIC_KEY_LINE =
	/^export const LICENSE_PUBLIC_KEY = '([A-Za-z0-9_-]*)';$/m;

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

const base64url = (bytes: Uint8Array) =>
	Buffer.from(bytes).toString('base64url');

function keygen(path: string | undefined) {
	if (!path)
		fail('Usage: node scripts/license-key.ts keygen <private-key.pem>');
	const target = resolve(path);
	if (!relative(root, target).startsWith('..'))
		fail(
			`${target} is inside the repository. Keep the private key outside it.`
		);
	if (existsSync(target))
		fail(`${target} exists: not overwriting a signing key.`);
	const module = readFileSync(keyModule, 'utf8');
	const current = PUBLIC_KEY_LINE.exec(module);
	if (!current) fail(`${keyModule} has no LICENSE_PUBLIC_KEY line to write.`);
	if (current[1])
		fail(
			`${keyModule} already holds a public key. Replacing it voids every key issued; empty its value first if that is meant.`
		);
	const { publicKey, privateKey } = generateKeyPairSync('ed25519');
	writeFileSync(target, privateKey.export({ type: 'pkcs8', format: 'pem' }), {
		mode: 0o600
	});
	// The raw key is the last 32 bytes of its SPKI encoding.
	const spki = publicKey.export({ type: 'spki', format: 'der' });
	const raw = base64url(spki.subarray(spki.length - 32));
	writeFileSync(
		keyModule,
		module.replace(
			PUBLIC_KEY_LINE,
			`export const LICENSE_PUBLIC_KEY = '${raw}';`
		)
	);
	console.log(
		`Wrote the private key to ${target}. Move it into your password manager.`
	);
	console.log(
		`Wrote the public key into ${relative(root, keyModule)}. Commit it.`
	);
}

/** Signs a payload into a key string. Exported for specs, which sign with their own key. */
export function signKey(
	payload: LicensePayload,
	privateKeyPem: string
): string {
	const encoded = base64url(new TextEncoder().encode(JSON.stringify(payload)));
	const signed = `${KEY_PREFIX}.${encoded}`;
	const signature = sign(
		null,
		Buffer.from(signed),
		createPrivateKey(privateKeyPem)
	);
	return `${signed}.${base64url(signature)}`;
}

async function issue(path: string | undefined, args: string[]) {
	if (!path)
		fail(
			'Usage: node scripts/license-key.ts issue <private-key.pem> --licensee … --kind … --expires …'
		);
	const { values } = parseArgs({
		args,
		options: {
			licensee: { type: 'string' },
			kind: { type: 'string' },
			product: { type: 'string' },
			issued: { type: 'string' },
			expires: { type: 'string' },
			id: { type: 'string' },
			site: { type: 'string', multiple: true }
		}
	});
	if (!values.licensee) fail('--licensee is required.');
	if (!LICENSE_KINDS.includes(values.kind as LicenseKind))
		fail(`--kind must be one of: ${LICENSE_KINDS.join(', ')}.`);
	if (!values.expires)
		fail('--expires is required (YYYY-MM-DD, the last day it counts).');
	// These keys go into public pages, in the <arbitrary-ui> tag: bound to the buyer's sites, a copy
	// does nothing elsewhere.
	if (values.kind !== 'company' && !values.site?.length)
		fail(
			'--site is required for embedded and white-label keys: each host the tag runs on.'
		);
	const payload: LicensePayload = {
		licensee: values.licensee,
		kind: values.kind as LicenseKind,
		...(values.product && { product: values.product }),
		issued: values.issued ?? new Date().toISOString().slice(0, 10),
		expires: values.expires,
		id: values.id ?? randomUUID(),
		...(values.site?.length
			? { sites: values.site.map((s) => s.trim().toLowerCase()) }
			: {})
	};
	const key = signKey(payload, readFileSync(resolve(path), 'utf8'));
	// Checked the way every host checks it, so a key this prints is one they accept.
	const check = await checkLicenseKey(key);
	if (!check.valid)
		fail(
			check.reason === 'signature'
				? 'The key does not verify against the public key in key.ts: this private key is not its pair.'
				: `The key would not be accepted: ${check.reason}. Check --kind, --product and the dates.`
		);
	console.log(key);
}

if (import.meta.main) {
	const [command, path, ...rest] = process.argv.slice(2);
	if (command === 'keygen') keygen(path);
	else if (command === 'issue') await issue(path, rest);
	else
		fail('Usage: node scripts/license-key.ts keygen|issue <private-key.pem> …');
}
