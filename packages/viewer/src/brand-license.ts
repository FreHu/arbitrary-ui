// Holds the brand options to a license key, for a host that sits in someone else's page: the tag and
// mountViewer. Without a valid key they change nothing, and the console says so once.
import {
	brandUnder,
	checkLicenseKey,
	licensedTo,
	siteAllowed,
	type LicenseCheck
} from '@arbitrary-ui/core/license/key';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { Brand } from './types';
import { inBackground } from './render/in-background';

/**
 * Holds the public keys license keys are checked against; unset, the built-in ones. Only specs set
 * it, through `checkKeysWith`.
 */
let publicKeys: readonly string[] | undefined;
export function checkKeysWith(key: string | undefined) {
	publicKeys = key === undefined ? undefined : [key];
}

/** Says why a key let the brand options through only in part or not at all, for the host to warn. */
export type BrandWarning =
	| { kind: 'ignored' }
	| { kind: 'offSite'; sites: readonly string[]; host: string };

/** Writes the warning mountViewer gives, naming its own option names. */
export function mountWarning(w: BrandWarning): string {
	return w.kind === 'offSite'
		? `mountViewer: this license key is for ${w.sites.join(', ')}, not ${w.host}. It counts as no key here.`
		: 'mountViewer: brand needs a valid license key (licenseKey), and this license allows only part of it. The line stays the product’s own. See https://ui.arbitrary.one/business';
}

/**
 * Checks the key a host was given, once per key, and applies it to the brand line asked for
 * (core's `brandUnder`). A key bound to other sites counts as none: a copy taken from a licensee's
 * page. `changed` runs when a check ends, for the host to show the line again.
 */
export class BrandLicense {
	#checked: { key: string; check: LicenseCheck | undefined } | undefined;
	#warned = '';
	#warnedSite = false;
	readonly #changed: () => void;
	readonly #warn: (w: BrandWarning) => void;

	constructor(changed: () => void, warn: (w: BrandWarning) => void) {
		this.#changed = changed;
		this.#warn = warn;
	}

	/**
	 * Returns the line to show and the licensee to credit. While a key is being checked, the
	 * product's own line shows.
	 */
	shown(
		brand: Brand | false | undefined,
		licenseKey: string | undefined,
		site: { protocol: string; hostname: string }
	): { brand: Brand | false | undefined; licensee: string | undefined } {
		const key = licenseKey?.trim() ?? '';
		if (this.#checked?.key !== key) this.#check(key);
		const checking = !!key && !this.#checked?.check;
		const found = this.#checked?.check;
		const offSite = !!found?.valid && !siteAllowed(found.license, site);
		if (offSite && found?.valid && !this.#warnedSite) {
			this.#warnedSite = true;
			this.#warn({
				kind: 'offSite',
				sites: found.license.sites ?? [],
				host: site.hostname
			});
		}
		const check = offSite ? undefined : found;
		const under = brandUnder(brand, check);
		const asked = stringify(brand ?? null) ?? '';
		if (under.ignored && !checking && this.#warned !== asked) {
			this.#warned = asked;
			this.#warn({ kind: 'ignored' });
		}
		return {
			brand: checking ? undefined : under.brand,
			licensee: licensedTo(check)
		};
	}

	#check(key: string) {
		const checking = { key, check: undefined };
		this.#checked = checking;
		if (!key) return;
		inBackground(
			checkLicenseKey(key, { publicKeys }).then((check) => {
				if (this.#checked !== checking) return;
				this.#checked = { key, check };
				this.#changed();
			})
		);
	}
}
