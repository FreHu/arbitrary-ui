// Decides whether a document read result may update the tab.

export interface LoadDecision {
	state: 'loading' | 'ready' | 'error' | 'invalid';
	startKnown?: string;
	nowKnown?: string;
	loadedVersion: string;
}

/**
 * A result from before a newer write this tab started is stale and is dropped. Any other result
 * is taken, including a version the tab already knows: retries after a failed read and the
 * reader's "Read the file again" need it, and DocumentViewer ignores an identical show.
 */
export function acceptLoaded(input: LoadDecision): boolean {
	return !(
		input.nowKnown !== undefined
		&& input.nowKnown !== input.startKnown
		&& input.loadedVersion !== input.nowKnown
	);
}
