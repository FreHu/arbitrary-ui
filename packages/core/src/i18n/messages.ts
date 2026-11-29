// Holds what the UI's words need before any catalog loads: the language they are written in, and the
// messages plugins add as they install. It imports nothing, so installing a plugin or listing the
// examples (core's plugins.ts, input/sidecar.ts) doesn't load the bundled catalogs: i18n/index.ts
// joins the plugins' messages to them whenever it loads.

/** Names the language the catalogs are written in, the last in every reader's line. */
export const SOURCE = 'en';

/** Holds a plugin's messages by language: `{ en: { 'music.play': 'Play' } }`. */
export type PluginMessages = Record<string, Record<string, string>>;

const added: [plugin: string, messages: PluginMessages][] = [];
let join: ((messages: PluginMessages) => void) | undefined;

/**
 * Adds a plugin's messages, by language. Each key starts with the plugin's name and a dot
 * (`music.play`), so no plugin takes another's words or the app's.
 */
export function addMessages(plugin: string, messages: PluginMessages) {
	for (const catalog of Object.values(messages)) {
		const wrong = Object.keys(catalog).find((k) => !k.startsWith(`${plugin}.`));
		if (wrong)
			throw new Error(
				`${plugin}: message ${wrong} doesn't start with "${plugin}."`
			);
	}
	added.push([plugin, messages]);
	join?.(messages);
}

/** Hands `to` every plugin's messages: those added so far at once, each one added later as it comes. */
export function joinMessages(to: (messages: PluginMessages) => void) {
	join = to;
	for (const [, messages] of added) to(messages);
}
