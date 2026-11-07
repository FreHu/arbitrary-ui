import type { Component } from 'svelte';
import {
	install as installCore,
	plugins,
	type Plugin
} from '@arbitrary-ui/core/plugins';
import type { Hint, Path } from '@arbitrary-ui/core/infer/hints';
import type { Formatted } from '@arbitrary-ui/core/infer/values';

/** What a plugin's component for a kind of value is given: the value, formatted, and where it sits. */
export interface ValueProps {
	f: Formatted;
	key?: string;
	value: unknown;
	/** The object or list holding the value. */
	parent?: unknown;
	path?: Path;
	hint?: Hint;
	depth: number;
	/** In a table cell, kept short. */
	clamp: boolean;
	/** A table cell's glimpse of a value that opens below (see ValueKind.opensBelow): nothing clickable. */
	summary: boolean;
	/** All of it, in the row below a table's cell. */
	open: boolean;
}

/** What a plugin's component for a structure view is given: what the view recognised, and where. */
export interface ViewProps<Model = unknown> {
	/** What StructureView.detect or .hinted returned. */
	model: Model;
	value: unknown;
	key?: string;
	parent?: unknown;
	path: Path;
	hint?: Hint;
	depth: number;
}

// Each view's component takes its own model: ViewProps<Notes> is no ViewProps<unknown>.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyViewComponent = Component<ViewProps<any>>;

/** A plugin as the viewer takes it, with the components that show its kinds of value and views. */
export interface ViewerPlugin extends Plugin {
	/** By kind (ValueKind.kind) or view (StructureView.name). */
	components?: Record<string, Component<ValueProps> | AnyViewComponent>;
}

/** Turns plugins on for every viewer on the page; a host calls it once, before mounting one. */
export const install = (...p: ViewerPlugin[]) => installCore(...p);

function componentNamed(name: string) {
	for (const p of plugins() as ViewerPlugin[]) {
		const c = p.components?.[name];
		if (c) return c;
	}
	return undefined;
}

/** The component an installed plugin shows a kind of value with. */
export const componentFor = (kind: string) =>
	componentNamed(kind) as Component<ValueProps> | undefined;

/** The component an installed plugin draws a structure view with. */
export const viewComponentFor = (view: string) =>
	componentNamed(view) as Component<ViewProps> | undefined;
