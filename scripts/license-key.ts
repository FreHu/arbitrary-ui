/**
 * Makes license signing keys and issues license keys. `checkLicenseKey` in
 * packages/core/src/license/key.ts reads what this writes.
 *
 *   node scripts/license-key.ts keygen <private-key.pem>
 *       makes a new Ed25519 key pair: the private key into that file, which must be outside the
 *       repository, and the public key added to LICENSE_PUBLIC_KEYS in key.ts. The keys issued so
 *       far keep counting. Run it once for the pair you issue with, and once more for a spare that
 *       waits apart from it, in case the first leaks (key.ts says how a leak is handled).
 *
 *   node scripts/license-key.ts issue <private-key.pem> --licensee "Acme Inc." --kind company \
 *       --expires 2027-11-30 [--product "Acme Console"] [--site acme.example --site "*.acme.example"]
 *       [--issued 2026-12-01] [--id INV-0042]
 *       prints a key. --product and --site are required for embedded and white-label; --site names
 *       the hosts the <arbitrary-ui> tag may run on under the key. --issued defaults to
 *       today, --id to a random one; give the invoice number so a key leads back to its sale.
 *       `-` in place of the file reads the private key from stdin, so it can come straight out of a
 *       password manager and never sit on disk. From a KeePass vault, through KeePassXC's CLI (it
 *       asks for the vault's password in the terminal):
 *
 *         keepassxc-cli attachment-export --stdout vault.kdbx "Arbitrary UI signing key" key.pem \
 *           | node scripts/license-key.ts issue - --licensee …
 *
 * Retiring a pair takes no command: delete its line from LICENSE_PUBLIC_KEYS, and its keys stop
 * counting in every copy released after that.
 *
 * The private keys never enter the repository, CI or a build: keys are issued on this machine.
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
/** Finds the LICENSE_PUBLIC_KEYS list in key.ts: its opening line, its entries, its closing line. */
const PUBLIC_KEYS_LIST =
	/^(export const LICENSE_PUBLIC_KEYS: readonly string\[\] = \[\n)((?:.*\n)*?)(\];)$/m;

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

const base64url = (bytes: Uint8Array) =>
	Buffer.from(bytes).toString('base64url');

/**
 * Adds a public key to the end of key.ts's LICENSE_PUBLIC_KEYS, with the month it was made, and
 * returns the module's new text; undefined when the module has no such list. Exported for specs.
 */
export function withPublicKey(
	module: string,
	raw: string,
	made: Date
): string | undefined {
	const list = PUBLIC_KEYS_LIST.exec(module);
	if (!list) return undefined;
	const [whole, open, entries, close] = list;
	// Each entry is a quoted key and its comment; written again as prettier keeps them, a comma after
	// every key but the last.
	const keys = [...entries.matchAll(/'([\w-]+)',?\s*(\/\/.*)?/g)].map(
		([, key, comment]) => ({ key, comment: comment?.trim() })
	);
	keys.push({ key: raw, comment: `// made ${made.toISOString().slice(0, 7)}` });
	const lines = keys.map(
		({ key, comment }, i) =>
			`\t'${key}'${i < keys.length - 1 ? ',' : ''}${comment ? ` ${comment}` : ''}\n`
	);
	return module.replace(whole, `${open}${lines.join('')}${close}`);
}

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
	const { publicKey, privateKey } = generateKeyPairSync('ed25519');
	// The raw key is the last 32 bytes of its SPKI encoding.
	const spki = publicKey.export({ type: 'spki', format: 'der' });
	const raw = base64url(spki.subarray(spki.length - 32));
	const module = withPublicKey(
		readFileSync(keyModule, 'utf8'),
		raw,
		new Date()
	);
	if (!module)
		fail(`${keyModule} has no LICENSE_PUBLIC_KEYS list to add the key to.`);
	writeFileSync(target, privateKey.export({ type: 'pkcs8', format: 'pem' }), {
		mode: 0o600
	});
	writeFileSync(keyModule, module);
	console.log(
		`Wrote the private key to ${target}. Move it into your password manager.`
	);
	console.log(
		`Added the public key to LICENSE_PUBLIC_KEYS in ${relative(root, keyModule)}. Commit it, and release: copies of the app accept its keys from that release on.`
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
			'Usage: node scripts/license-key.ts issue <private-key.pem | -> --licensee … --kind … --expires …'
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
	// File descriptor 0 is stdin.
	const pem = readFileSync(path === '-' ? 0 : resolve(path), 'utf8');
	const key = signKey(payload, pem);
	// Checked the way every host checks it, so a key this prints is one they accept.
	const check = await checkLicenseKey(key);
	if (!check.valid)
		fail(
			check.reason === 'signature'
				? 'The key does not verify against any public key in key.ts: this private key is not one of their pairs.'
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
