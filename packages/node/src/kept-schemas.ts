// Keeps the schemas downloaded from the web in a folder, one file each, so they aren't asked for again at
// every opening and still apply without a connection.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Holds a schema as it was downloaded. */
export interface KeptSchema {
	/** Holds the address asked for. */
	url: string;
	/** Holds the address it came from in the end, after redirects. */
	from: string;
	text: string;
	etag?: string;
	/** Says when it was last known to be current, in ms. */
	checked: number;
}

export class KeptSchemas {
	readonly #dir: string;
	/** Holds the copies read or written since the program started: all there is where the folder can't be written. */
	readonly #held = new Map<string, KeptSchema>();

	constructor(dir: string) {
		this.#dir = dir;
	}

	#fileOf(url: string) {
		const name = createHash('sha256').update(url).digest('hex');
		return join(this.#dir, `${name}.json`);
	}

	/** Reads the copy of the schema at `url`; undefined where there is none, or it is damaged. */
	async read(url: string): Promise<KeptSchema | undefined> {
		const held = this.#held.get(url);
		if (held) return held;
		try {
			const kept = JSON.parse(
				// eslint-disable-next-line local/decoded-text -- written below, in UTF-8
				await readFile(this.#fileOf(url), 'utf8')
			) as Partial<KeptSchema> | null;
			if (
				kept?.url !== url
				|| typeof kept.text !== 'string'
				|| typeof kept.from !== 'string'
				|| typeof kept.checked !== 'number'
			)
				return undefined;
			this.#held.set(url, kept as KeptSchema);
			return kept as KeptSchema;
		} catch {
			return undefined;
		}
	}

	/** Keeps a copy, in place of the one before it. */
	async write(kept: KeptSchema): Promise<void> {
		this.#held.set(kept.url, kept);
		const file = this.#fileOf(kept.url);
		const part = `${file}.${process.pid}.part`;
		try {
			await mkdir(this.#dir, { recursive: true });
			// Another window may read it meanwhile: it finds the old copy or the new one, never half.
			// eslint-disable-next-line no-restricted-properties -- texts and a time, and this package imports no other
			await writeFile(part, JSON.stringify(kept));
			await rename(part, file);
		} catch (e) {
			console.warn('Arbitrary UI: a schema was not kept for later', e);
		}
	}
}
