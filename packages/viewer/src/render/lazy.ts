// Makes a component whose code loads when it first shows: `lazy(() => import('./Chart.svelte'))`. What
// only some documents need (a plugin's view, the structure diagram) then stays out of the code a page
// loads up front: the web app and the <arbitrary-ui> tag fetch it as a chunk the first time it draws.
// The component exists at once, so whoever looks components up (a plugin's, a view's) finds it.
import type { Component, ComponentInternals } from 'svelte';
import Lazy from './Lazy.svelte';

/** Holds a lazy component's loader, and the component once it has loaded. */
export interface Loaded<P extends Record<string, unknown>> {
	component?: Component<P>;
	load(): Promise<Component<P>>;
}

/** Makes a component that loads `load`'s module the first time it shows, then draws its default export. */
export function lazy<P extends Record<string, unknown>>(
	load: () => Promise<{ default: Component<P> }>
): Component<P> {
	let loading: Promise<Component<P>> | undefined;
	const loaded: Loaded<P> = {
		load: () =>
			(loading ??= load().then((m) => {
				loaded.component = m.default;
				return m.default;
			}))
	};
	// Passes the props object through as it is: it is reactive, so the drawn component follows it.
	return ((internals: ComponentInternals, props: P) =>
		Lazy(internals, { loaded, props } as never)) as Component<P>;
}
