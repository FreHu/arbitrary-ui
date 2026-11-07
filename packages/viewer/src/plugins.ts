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

/** A plugin as the viewer takes it: kinds of value, and the components that show them. */
export interface ViewerPlugin extends Plugin {
	/** By kind (ValueKind.kind). */
	components?: Record<string, Component<ValueProps>>;
}

/** Turns plugins on for every viewer on the page; a host calls it once, before mounting one. */
export const install = (...p: ViewerPlugin[]) => installCore(...p);

/** The component an installed plugin shows a kind of value with. */
export function componentFor(kind: string): Component<ValueProps> | undefined {
	for (const p of plugins() as ViewerPlugin[]) {
		const c = p.components?.[kind];
		if (c) return c;
	}
	return undefined;
}
