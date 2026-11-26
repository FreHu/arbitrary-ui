// Defines themes: CSS for the preview, between the default look and a file's own CSS. The built-in ones
// are every `name.theme.css` next to this file; a reader's own come from `.theme.css` files in an
// opened folder. See paper.theme.css for what a theme can set.
import { THEME_SUFFIX } from '@arbitrary-ui/core/input/sidecar';

export interface Theme {
	/** Holds `builtin:paper`, or `folder:<entry id>:<path>` for a reader's own. */
	id: string;
	name: string;
	/** Holds the description from the file's first comment: `Paper: warm paper and ink` describes after the colon. */
	description?: string;
	css: string;
}

/** Turns `ocean-blue.theme.css` into "Ocean blue"; the first comment's `Name:` wins when there is one. */
export function themeOf(id: string, fileName: string, css: string): Theme {
	const first = /^\s*\/\*\s*([^:*]+?)\s*:\s*([^*]*?)\s*\*\//.exec(css);
	const stem = fileName.replace(THEME_SUFFIX, '').replace(/[-_]+/g, ' ');
	return {
		id,
		name: first?.[1] ?? stem.charAt(0).toUpperCase() + stem.slice(1),
		description: first?.[2] || undefined,
		css
	};
}

/**
 * Picks three colors to show a theme by in a list: its page, its accent and its first chart
 * color, as its light version sets them. Ones it leaves alone show the default look's.
 */
export function swatch(css: string): [string, string, string] {
	const value = (name: string, fallback: string) =>
		new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(css)?.[1].trim() ?? fallback;
	return [
		value('--color-canvas', 'oklch(98.5% 0 none)'),
		value('--color-accent', 'oklch(50% 0.134 242.749)'),
		value('--cat-1', '#2a78d6')
	];
}

const files = import.meta.glob<string>('./*.theme.css', {
	query: '?raw',
	import: 'default',
	eager: true
});

const BUILT_IN = 'builtin:';

export const builtInThemes: Theme[] = Object.entries(files)
	.map(([path, css]) => {
		const name = path.slice(2);
		return themeOf(`${BUILT_IN}${name.replace(THEME_SUFFIX, '')}`, name, css);
	})
	.sort((a, b) => a.name.localeCompare(b.name));

/** Returns a built-in theme's short name, as a setting or a flag gives it (`paper`); undefined for a reader's own. */
export const builtInName = (t: Theme): string | undefined =>
	t.id.startsWith(BUILT_IN) ? t.id.slice(BUILT_IN.length) : undefined;

/** Maps a built-in theme's earlier short name, still in settings saved by 0.1.0, to its current one. */
const RENAMED: Record<string, string> = {
	'colour-blind-safe': 'color-blind-safe'
};

/** Finds the built-in theme by its short name (`paper`), or by a name it had before. */
export const builtInTheme = (name: string): Theme | undefined => {
	const current = RENAMED[name] ?? name;
	return builtInThemes.find((t) => t.id === `${BUILT_IN}${current}`);
};

/** Gives a saved theme id (`builtin:paper`) as it is now, for one saved under a name since changed. */
export const currentThemeId = (id: string): string =>
	id.startsWith(BUILT_IN) && RENAMED[id.slice(BUILT_IN.length)]
		? `${BUILT_IN}${RENAMED[id.slice(BUILT_IN.length)]}`
		: id;
