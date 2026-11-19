// Shares one render among the tests of a `describe`, for specs that check several things of one page.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterAll, beforeEach } from 'vitest';
import { render } from 'vitest-browser-svelte';

/** Unmounts what `renderOnce`'s render mounted; set only while it renders. */
let kept: (() => Promise<void>)[] | undefined;

/** Describes what a render gives back: new props for the component, as vitest-browser-svelte's `rerender`. */
export interface Rendered<P> {
	rerender: (props: Partial<P>) => Promise<void>;
}

/**
 * Renders `Component` as vitest-browser-svelte's `render` does; inside `renderOnce`, mounted so
 * that its cleanup before each test leaves it on the page.
 */
export async function renderView<P extends Record<string, unknown>>(
	Component: Component<P>,
	props: NoInfer<P>
): Promise<Rendered<P>> {
	if (!kept) return render(Component, props);
	// Shallow, as vitest-browser-svelte's props: a document held deep in $state is ~100x slower.
	let current = $state.raw(props);
	const shown = new Proxy({} as P, {
		get: (_, key) => Reflect.get(current, key),
		has: (_, key) => Reflect.has(current, key),
		ownKeys: () => Reflect.ownKeys(current),
		getOwnPropertyDescriptor: (_, key) =>
			Reflect.getOwnPropertyDescriptor(current, key)
	});
	const target = document.body.appendChild(document.createElement('div'));
	const component = mount(Component, { target, props: shown });
	flushSync();
	kept.push(async () => {
		await unmount(component);
		target.remove();
	});
	return {
		rerender: async (next) => {
			current = { ...current, ...next };
			flushSync();
		}
	};
}

/**
 * Runs `rendering` once before the first test of the `describe` that calls this, and keeps what
 * it rendered (through `show` or `renderView`) until after the last. The tests share the page:
 * the read-only ones go first, and one that needs an earlier one's state says so.
 */
export function renderOnce(
	rendering: () => Promise<unknown>,
	timeout?: number
) {
	const mine: (() => Promise<void>)[] = [];
	let done = false;
	// Before the first test rather than in beforeAll, which can't poll (expect.poll).
	beforeEach(async () => {
		if (done) return;
		done = true;
		kept = mine;
		try {
			await rendering();
		} finally {
			kept = undefined;
		}
	}, timeout);
	afterAll(async () => {
		for (const f of mine.splice(0)) await f();
	});
}
