// Holds whether the chat app shows the page in full screen, for the toolbar's button.
import type { ToolbarTools } from '@arbitrary-ui/viewer/preview-page/toolbar';

export class FullScreen implements ToolbarTools {
	/** Tells whether the page fills the chat app's window; undefined where the app doesn't offer that. */
	filled = $state<boolean>();
	readonly #ask: (on: boolean) => void;

	constructor(ask: (on: boolean) => void) {
		this.#ask = ask;
	}

	fill(on: boolean) {
		this.#ask(on);
	}
}
