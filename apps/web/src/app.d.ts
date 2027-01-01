// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
/// <reference types="unplugin-icons/types/svelte5" />
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			/** Holds where you were in each pane when you jumped from here (Alt+click), for Back to return to. */
			view?: import('./routes/app/address').ViewState;
			/** Names an entry a jump left or made: where you were in it is kept as Back and Forward leave it too. */
			step?: string;
		}
		// interface Platform {}
	}
}

export {};
