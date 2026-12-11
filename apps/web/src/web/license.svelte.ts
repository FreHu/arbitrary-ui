/**
 * Holds the license key of a self-hosted copy of the web app and what checking it found. The public
 * site is free for everyone and asks for none. A key comes from the settings' field, kept in this
 * browser, or from `license-key.txt` beside the copy, which a company deploys once for everyone.
 * The field wins: a person can enter their own.
 *
 * Checking is offline (core's `checkLicenseKey`). The only request is for that file, to the app's
 * own host, and never on the public site, which has none.
 */
import {
	checkLicenseKey,
	licensedTo,
	type LicenseCheck
} from '@arbitrary-ui/core/license/key';
import { load, remove, save } from '@arbitrary-ui/core/input/storage';
import { SITE } from '@arbitrary-ui/core/site';

/** Names where the license key is kept; starting over leaves it. */
export const LICENSE_KEY = 'arbitrary-ui:license-key';
/** Names the file a self-hosted copy carries the key in, beside its pages. */
export const KEY_FILE = 'license-key.txt';

export class License {
	/** Holds the key typed or pasted into the settings. */
	#typed = $state(load(LICENSE_KEY) ?? '');
	/** Holds the key from the file beside a self-hosted copy, once read. */
	#fromFile = $state('');
	/** Holds what checking the key in force found; unset while there is none or it is being checked. */
	check = $state.raw<LicenseCheck>();
	/** Says the first check has finished: until then nothing is known, and the notice waits. */
	checked = $state(false);
	/**
	 * Says the app runs off the public site: a copy someone hosts, which a company needs a license
	 * for. Only there does the app ask for a key.
	 */
	selfHosted = $state(false);
	#checking = 0;
	#publicKeys: readonly string[] | undefined;

	/** Takes the public key keys are checked against; unset, the built-in ones. Specs pass their own. */
	constructor(publicKey?: string) {
		this.#publicKeys = publicKey === undefined ? undefined : [publicKey];
	}

	get typed() {
		return this.#typed;
	}

	/** Says the key in force came from the file beside the app, not from this browser. */
	get fromFile() {
		return !this.#typed.trim() && !!this.#fromFile;
	}

	/** Names the licensee for the badge and the brand line; unset without a valid key. */
	get licensee() {
		return licensedTo(this.check);
	}

	/** Keeps the key typed into the settings, or forgets it when blank, and checks again. */
	setTyped(key: string) {
		this.#typed = key;
		if (key.trim()) save(LICENSE_KEY, key.trim());
		else remove(LICENSE_KEY);
		return this.#recheck();
	}

	/** Reads the file beside a self-hosted copy, then checks whichever key is in force. */
	async start(fetchFile: typeof fetch = fetch) {
		this.selfHosted = `${location.origin}/` !== SITE;
		if (this.selfHosted) {
			try {
				// Relative to the page, so a copy served under a path finds the file beside its pages.
				const res = await fetchFile(KEY_FILE, {
					cache: 'no-cache'
				});
				const type = res.headers.get('content-type') ?? '';
				// A host that answers every path with the app's page isn't holding a key.
				if (res.ok && !type.includes('html'))
					this.#fromFile = (await res.text()).trim();
			} catch {
				/* no file, or no network: the app works the same, without a key */
			}
		}
		await this.#recheck();
	}

	async #recheck() {
		const run = ++this.#checking;
		const key = this.#typed.trim() || this.#fromFile;
		const check = key
			? await checkLicenseKey(key, { publicKeys: this.#publicKeys })
			: undefined;
		if (run !== this.#checking) return;
		this.check = check;
		this.checked = true;
	}
}
