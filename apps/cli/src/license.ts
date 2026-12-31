// Holds `export`'s brand flags to a license key, as the tag holds its attributes: without a valid key
// they change nothing, and a warning says so. The key comes from an environment variable or a file in
// the user's config folder; checking it is offline.
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
	brandUnder,
	checkLicenseKey,
	licensedTo
} from '@arbitrary-ui/core/license/key';
import { textIn } from '@arbitrary-ui/core/input/text-in';
import type { Brand } from '@arbitrary-ui/viewer/types';

/** Names the environment variable that holds the license key. */
export const LICENSE_KEY_ENV = 'ARBITRARY_UI_LICENSE_KEY';

/**
 * Finds the file that holds the license key when the environment variable doesn't: `license-key` in
 * the user's config folder (`%APPDATA%\arbitrary-ui` on Windows, `$XDG_CONFIG_HOME/arbitrary-ui` or
 * `~/.config/arbitrary-ui` elsewhere).
 */
export function licenseKeyFile(
	env: NodeJS.ProcessEnv = process.env,
	platform: NodeJS.Platform = process.platform
): string {
	const config =
		platform === 'win32' && env.APPDATA
			? env.APPDATA
			: (env.XDG_CONFIG_HOME ?? join(homedir(), '.config'));
	return join(config, 'arbitrary-ui', 'license-key');
}

/** Reads the license key: the environment variable's, else the file's; undefined when neither has one. */
export async function readLicenseKey(
	env: NodeJS.ProcessEnv = process.env
): Promise<string | undefined> {
	const fromEnv = env[LICENSE_KEY_ENV]?.trim();
	if (fromEnv) return fromEnv;
	try {
		return textIn(await readFile(licenseKeyFile(env))).trim() || undefined;
	} catch {
		return undefined;
	}
}

/**
 * Applies the license key to the brand flags (core's `brandUnder`): the line to write, the licensee
 * the product's own line credits, and a warning when the flags asked for more than the key allows.
 * `publicKeys`: specs check against their own.
 */
export async function brandUnderKey(
	brand: Brand | false | undefined,
	key: string | undefined,
	publicKeys?: readonly string[]
): Promise<{
	brand: Brand | false | undefined;
	licensee: string | undefined;
	warning?: string;
}> {
	const check = key ? await checkLicenseKey(key, { publicKeys }) : undefined;
	const under = brandUnder(brand, check);
	const out = { brand: under.brand, licensee: licensedTo(check) };
	if (!under.ignored) return out;
	let why = 'this license allows only part of them';
	if (!check)
		why = `no license key was found (${LICENSE_KEY_ENV}, or ${licenseKeyFile()})`;
	else if (!check.valid)
		why = `the license key is ${check.reason === 'expired' ? 'expired' : 'not valid'}`;
	return {
		...out,
		warning: `--brand, --brand-link and --no-brand need a valid license key, and ${why}. The line stays the product's own. See https://ui.arbitrary.one/business`
	};
}
