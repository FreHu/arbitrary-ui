// Loads the schemas a previewed file goes by from the web, without holding the preview up: what is kept is
// given at once, the rest downloads and the preview is sent again. What may load is the caller's rule
// (schema-sites.ts); what can't, and why, goes to the note above the data (core's schema-note.ts).
import {
	fetchSchema,
	publicAddress,
	type Allows
} from '@arbitrary-ui/node/fetch-schema';
import type { KeptSchemas } from '@arbitrary-ui/node/kept-schemas';
import type {
	SchemaFailure,
	SchemaLoad
} from '@arbitrary-ui/core/input/schema-note';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/** Says what holds for every address now. */
export interface SchemaRules {
	/** Says why nothing loads from the web at all: downloads are off in the editor, or the workspace isn't trusted. */
	blocked?: 'off' | 'untrusted';
	allows: Allows;
}

/** Sets how long a copy is taken as current without asking its site. */
const CURRENT_MS = 2 * 24 * 60 * 60 * 1000;
/** Caps what one file's schemas hold together. */
const TOTAL_MAX = 8 * 1024 * 1024;

export class WebSchemas {
	/** Says of each address read since `start` why it isn't loaded, or is an old copy. */
	loads: Record<string, SchemaLoad> = {};
	#size = 0;
	/** Holds the sites the reader let this file's schemas load from, for as long as the file shows. */
	#once = new Set<string>();
	#failed = new Map<string, SchemaFailure>();
	readonly #loading = new Set<string>();
	readonly #rules: () => SchemaRules;
	readonly #kept: KeptSchemas;
	readonly #changed: () => void;
	readonly #fetch: typeof fetchSchema;

	/** Takes `changed`, called once a schema came or failed: the file is to be read again. */
	constructor(
		rules: () => SchemaRules,
		kept: KeptSchemas,
		changed: () => void,
		fetchOne = fetchSchema
	) {
		this.#rules = rules;
		this.#kept = kept;
		this.#changed = changed;
		this.#fetch = fetchOne;
	}

	/** Forgets what was answered and what failed: another file shows. */
	reset() {
		this.#once = new Set();
		this.#failed = new Map();
		this.start();
	}

	/** Starts a reading of the file: `read` is then asked for each address it needs. */
	start() {
		this.loads = {};
		this.#size = 0;
	}

	#allows(url: string): ReturnType<Allows> {
		if (!URL.canParse(url)) return undefined;
		return (
			this.#rules().allows(url)
			?? (this.#once.has(new URL(url).host) ? 'allowed' : undefined)
		);
	}

	/** Gives the schema at `url` where a copy is kept, and starts to download it where it is to be. */
	async read(url: string): Promise<string | undefined> {
		const { loads } = this;
		const { blocked } = this.#rules();
		if (blocked) {
			setOwn(loads, url, { why: blocked });
			return undefined;
		}
		if (!this.#allows(url)) {
			setOwn(
				loads,
				url,
				publicAddress(url)
					? { why: 'ask' }
					: { why: 'failed', failure: { reason: 'address' } }
			);
			return undefined;
		}
		const found = await this.#kept.read(url);
		// A copy that came through a site no longer allowed is asked for again, and stops there.
		const copy = found && this.#allows(found.from) ? found : undefined;
		const failure = this.#failed.get(url);
		if (!copy || Date.now() - copy.checked > CURRENT_MS) {
			if (!failure) this.#load(url);
			if (!copy) {
				setOwn(
					loads,
					url,
					failure ? { why: 'failed', failure } : { why: 'loading' }
				);
				return undefined;
			}
			if (failure)
				setOwn(loads, url, { why: 'old', since: copy.checked, failure });
		}
		this.#size += copy.text.length;
		if (this.#size > TOTAL_MAX) {
			setOwn(loads, url, { why: 'failed', failure: { reason: 'total' } });
			return undefined;
		}
		return copy.text;
	}

	/** Downloads the schema at `url` in the background. */
	#load(url: string) {
		if (this.#loading.has(url)) return;
		this.#loading.add(url);
		const failed = this.#failed;
		this.#download(url)
			.then((failure) => {
				if (failure) failed.set(url, failure);
			})
			// fetchSchema and KeptSchemas say what went wrong; anything else reads as no connection.
			.catch(() => failed.set(url, { reason: 'network' }))
			.finally(() => {
				this.#loading.delete(url);
				this.#changed();
			});
	}

	async #download(url: string): Promise<SchemaFailure | undefined> {
		const copy = await this.#kept.read(url);
		// The rule is asked at each redirect: it may have changed since the reading started.
		const allows: Allows = (at) =>
			this.#rules().blocked ? undefined : this.#allows(at);
		const usable = copy && allows(copy.from) ? copy : undefined;
		const got = await this.#fetch(url, allows, { etag: usable?.etag });
		if ('failed' in got) return got.failed;
		const checked = Date.now();
		if ('text' in got) await this.#kept.write({ url, ...got, checked });
		else if (usable) await this.#kept.write({ ...usable, checked });
		return undefined;
	}

	/**
	 * Loads the schema at `url` on the reader's word: **Load schema**, or **Try again**. `ask` puts the
	 * question for an address that isn't allowed yet, the one it moved to where it did.
	 */
	async load(url: string, ask: (url: string) => Promise<boolean>) {
		if (this.#rules().blocked) return;
		const failure = this.#failed.get(url);
		const at = failure?.reason === 'moved' ? failure.to : url;
		const once = this.#once;
		if (!this.#allows(at)) {
			if (!publicAddress(at) || !(await ask(at))) return;
			// Kept in the settings by "Always"; else for this file, while it shows.
			if (!this.#allows(at)) once.add(new URL(at).host);
		}
		this.#failed.clear();
		this.#changed();
	}
}
