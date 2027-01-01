// Holds what the reader picks in the viewer that isn't of a document: whether outlines show, which way the
// structure is drawn. Every such choice goes through here, to the store its host gives.
import { createContext } from 'svelte';
import type { SettingsStore } from '../settings.svelte.ts';

/** Names where each choice is kept in the store. */
export const PICKS = {
	/** Holds whether markdown pages show their outline: `off` once the reader hid it. */
	outline: 'arbitrary-ui:outline',
	/** Holds whether a document's find bar lists its matches: `on` once the reader asked. */
	findList: 'arbitrary-ui:find-list',
	structureMode: 'arbitrary-ui:structure-mode',
	structureSchema: 'arbitrary-ui:structure-schema',
	/** Holds how a markdown file's structure shows its files: `diagram`, else the list. */
	linkedMode: 'arbitrary-ui:linked-mode',
	/** Holds `seen` once the reader zoomed a diagram's pane: the hint that says how goes for good. */
	zoomHint: 'arbitrary-ui:diagram-zoom-hint'
} as const;

/** Holds the choices of one host's page. Without a store they last as long as the page, and nothing is kept. */
export class Picks {
	readonly #store: SettingsStore | undefined;
	// Not state: `#version` tells of changes, those in the store too.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #made = new Map<string, string>();
	/** Counts the choices made and read again: a store tells of no change itself. */
	#version = $state(0);

	constructor(store?: SettingsStore) {
		this.#store = store;
	}

	get(key: string): string | null {
		void this.#version;
		return this.#made.get(key) ?? this.#store?.load(key) ?? null;
	}

	/** Makes a choice and keeps it: only on the reader's own pick, never as a view opens. */
	set(key: string, value: string) {
		this.#made.set(key, value);
		this.#store?.save(key, value);
		this.#version++;
	}

	/** Reads the store again, after another page changed it. */
	reload() {
		if (this.#store) this.#made.clear();
		this.#version++;
	}
}

/** Holds the choices on a page whose host gives no store (the tag, an exported page), one set for all on it. */
export const pagePicks = new Picks();

const [getPicks, providePicks, hasPicks] = createContext<Picks>();
export { providePicks };

/** Returns the choices of the host around a component: call it as the component starts. */
export const picks = (): Picks => (hasPicks() ? getPicks() : pagePicks);
