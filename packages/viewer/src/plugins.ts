import type { Component } from 'svelte';
import {
	install as installCore,
	plugins,
	type Plugin
} from '@arbitrary-ui/core/plugins';
import { own } from '@arbitrary-ui/core/infer/record';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { Formatted } from '@arbitrary-ui/core/infer/values';

/** Describes what a plugin's component for a kind of value is given: the value, formatted, and where it sits. */
export interface ValueProps {
	f: Formatted;
	key?: string;
	value: unknown;
	/** Points to the object or list holding the value. */
	parent?: unknown;
	path?: Path;
	fieldOptions?: FieldOptions;
	depth: number;
	/** Marks a value in a table cell, kept short. */
	clamp: boolean;
	/** Marks a table cell's glimpse of a value that opens below (see ValueKind.opensBelow): nothing clickable. */
	summary: boolean;
	/** Marks showing all of it, in the row below a table's cell. */
	open: boolean;
}

/** Describes what a plugin view's component is given: what the view recognized, and where. */
export interface ViewProps<Model = unknown> {
	/** Holds what PluginView.detect or .fromOptions returned. */
	model: Model;
	value: unknown;
	key?: string;
	parent?: unknown;
	path: Path;
	fieldOptions?: FieldOptions;
	depth: number;
}

// Each view's component takes its own model: ViewProps<Notes> is no ViewProps<unknown>.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyViewComponent = Component<ViewProps<any>>;

/** Describes an object's field that fits on one line, for an object layout. */
export interface ObjectField {
	key: string;
	value: unknown;
}

/** Describes how a plugin lays out an object's one-line fields; keys not its own are ignored. */
export interface ObjectLayout {
	/** Lists fields that take their row whole, their label read only by screen readers. */
	wholeRow?: ReadonlySet<string>;
	/** Names a field to put in a column of its own beside the others where there's room, else under them. */
	aside?: string;
}

/** Lays out one object's fields, again whenever they change. */
export type LayOutObject = (o: {
	value: Record<string, unknown>;
	path: Path;
	fields: ObjectField[];
}) => ObjectLayout;

/** Describes what a plugin's component for a fenced block in markdown is given. */
export interface FenceProps {
	/** Holds the block's text, as written between its fences. */
	code: string;
	/** Holds the language its fence names, lower case: `mermaid`. */
	lang: string;
	/** Marks code in a line (`inlineCode`), not a block of its own. */
	inline?: boolean;
}

/** Describes a fenced block's drawing that reads only some of its language's blocks: the rest stay code. */
export interface FenceDrawing {
	component: Component<FenceProps>;
	draws(code: string): boolean;
}

/** Describes a plugin for the viewer, with the components that show its kinds of value and views. */
export interface ViewerPlugin extends Plugin {
	/** Holds the components by kind (ValueKind.kind) or view (PluginView.name). */
	components?: Record<string, Component<ValueProps> | AnyViewComponent>;
	/**
	 * Draws markdown's fenced blocks, by the language their fence names (`mermaid`, `math`): the
	 * component shows in place of the code, which stays in the page for search and copying.
	 */
	fences?: Record<string, Component<FenceProps> | FenceDrawing>;
	/**
	 * Draws inline code that names a language (`<code class="language-math">`, which a plugin's
	 * markdown syntax writes): the component shows in its place in the line.
	 */
	inlineCode?: Record<string, Component<FenceProps>>;
	/**
	 * Runs as each object view starts, inside it: Svelte context set here reaches the object's
	 * fields (a sound and its lyrics sharing where the sound is). Returns how to lay it out.
	 */
	objectLayout?: () => LayOutObject;
	/** Holds icons by the names its core half uses (FileType.together.icon). */
	icons?: Record<string, Component<{ class?: string }>>;
	/**
	 * Appears in the status bar of a host that has one (the web app), for as long as the page
	 * lives, whatever document is open: what goes on while the reader works (a song playing).
	 * Hosts without one show nothing; the plugin works without it.
	 */
	statusBar?: Component;
}

/** Lists what installed plugins show in a host's status bar. */
export const statusBarItems = (): Component[] =>
	(plugins() as ViewerPlugin[]).flatMap((p) =>
		p.statusBar ? [p.statusBar] : []
	);

/** Starts every installed plugin's object layout: an object view calls it as it starts. */
export const objectLayouts = (): LayOutObject[] =>
	(plugins() as ViewerPlugin[]).flatMap((p) =>
		p.objectLayout ? [p.objectLayout()] : []
	);

/** Turns plugins on for every viewer on the page; a host calls it once, before mounting one. */
export const install = (...p: ViewerPlugin[]) => installCore(...p);

function componentNamed(name: string) {
	for (const p of plugins() as ViewerPlugin[]) {
		const c = p.components && own(p.components, name);
		if (c) return c;
	}
	return undefined;
}

/** Finds the component an installed plugin shows a kind of value with. */
export const componentFor = (kind: string) =>
	componentNamed(kind) as Component<ValueProps> | undefined;

/** Finds the component that draws an installed plugin's view. */
export const viewComponentFor = (view: string) =>
	componentNamed(view) as Component<ViewProps> | undefined;

/**
 * Finds the component an installed plugin draws a fenced block of `lang` with, or inline code. With
 * `code`, only one that draws that block.
 */
export function fenceComponentFor(
	lang: string,
	{ inline = false, code }: { inline?: boolean; code?: string } = {}
): Component<FenceProps> | undefined {
	for (const p of plugins() as ViewerPlugin[]) {
		const drawn = inline ? p.inlineCode : p.fences;
		const c = drawn && own(drawn, lang);
		if (!c) continue;
		if (!('draws' in c)) return c;
		if (code === undefined || c.draws(code)) return c.component;
	}
	return undefined;
}

/** Finds the icon an installed plugin gives under `name`. */
export function iconFor(
	name: string | undefined
): Component<{ class?: string }> | undefined {
	if (name === undefined) return undefined;
	for (const p of plugins() as ViewerPlugin[]) {
		const icon = p.icons && own(p.icons, name);
		if (icon) return icon;
	}
	return undefined;
}
