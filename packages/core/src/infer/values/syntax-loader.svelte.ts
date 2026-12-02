// Loads twinkle.ts, and twinkleplop with it, the first time code asks for one of its languages: a
// page that colors no code never loads it. What colored code before it arrived reads `twinkle()`
// in a $derived, so it colors again once it's here.
import type * as Twinkle from './twinkle';

let loaded = $state.raw<typeof Twinkle>();
let loading: Promise<void> | undefined;

/** Loads twinkleplop's grammars, once; resolves when code colors with them. */
export function loadSyntax(): Promise<void> {
	loading ??= import('./twinkle').then(
		(m) => {
			loaded = m;
		},
		(e: unknown) => {
			// Tried again on the next code to color: a chunk that failed to load may load later.
			loading = undefined;
			throw e;
		}
	);
	return loading;
}

/** Tells whether twinkleplop has started loading, or has loaded, without starting it. */
export const syntaxRequested = () => loading !== undefined;

/**
 * Starts loading twinkleplop ahead of the code that will need it: a document read that holds such
 * code. Reads no state, so a $derived that reads a document doesn't read it again once it's here.
 */
export function loadSyntaxSoon() {
	if (!loading) loadSyntax().catch((e: unknown) => console.error(e));
}

/**
 * Returns twinkle.ts once loaded, else starts loading it and returns undefined: code colors with
 * speed-highlight meanwhile. Read in a $derived, it colors that code again when twinkle.ts arrives.
 */
export function twinkle(): typeof Twinkle | undefined {
	if (!loaded) loadSyntaxSoon();
	return loaded;
}
