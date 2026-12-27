// Loads the <arbitrary-ui> tag the site's pages show data with: the same script a customer's page
// loads (docs/embedding.md), built into static/embed by `build:tag`, not the viewer bundled in.

/** Describes what the site's pages set on a tag: its properties, as docs/embedding.md lists them. */
export interface Tag extends HTMLElement {
	text: string;
	/** Takes files to compare, `{ name, text }` each; setting it clears `text`. */
	files: { name: string; text: string }[] | undefined;
	name: string | undefined;
	/** Takes an aui file's options, as an object or its text. */
	options: object | string;
	css: string;
	localFile: ((path: string) => Promise<Blob | undefined>) | undefined;
}

/** Describes a built-in theme, as the tag's `themes` lists them. */
export interface TagTheme {
	name: string;
	label: string;
	description?: string;
}

/**
 * Runs work nobody waits on, as the viewer's `inBackground` does, a failure to the console: the
 * site's pages have no toast, and the viewer's would bring the UI's words with it.
 */
export function inBackground(work: Promise<unknown>) {
	work.catch((e: unknown) => console.error(e));
}

let loading: Promise<void> | undefined;

/** Adds the tag's script to the page once; resolves when `<arbitrary-ui>` is defined. */
export function loadTag(): Promise<void> {
	loading ??= new Promise<void>((done, fail) => {
		const script = document.createElement('script');
		script.type = 'module';
		// Not `asset()`: it types its argument from the files in static/ at sync time, and static/embed
		// is build output, missing from a fresh clone, so the check would pass only after a build.
		// The site has no base path.
		script.src = '/embed/arbitrary-ui.js';
		script.onerror = () =>
			fail(new Error('The <arbitrary-ui> script did not load'));
		document.head.append(script);
		customElements.whenDefined('arbitrary-ui').then(() => done(), fail);
	});
	return loading;
}

/** Lists the built-in themes the tag offers, once it has loaded. */
export const tagThemes = (): TagTheme[] =>
	(
		customElements.get('arbitrary-ui') as unknown as
			| { themes?: TagTheme[] }
			| undefined
	)?.themes ?? [];
