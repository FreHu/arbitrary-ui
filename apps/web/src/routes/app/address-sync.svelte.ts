import { goto } from '$app/navigation';
import { page } from '$app/state';
import { tick } from 'svelte';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import {
	addressQuery,
	placeOf,
	readAddress,
	type Address,
	type Shown,
	type ViewState
} from './address.ts';

/** Says what the address follows and how it is followed back. */
export interface AddressHost {
	/**
	 * Says what shows is settled enough to name: until the remembered folders list, a folder has no
	 * name, and what the app still opens by itself belongs to the step under way.
	 */
	ready: () => boolean;
	/** Says what shows, for the address to name. */
	shown: () => Shown;
	/** Shows what an address names, when Back or Forward lands on it, and where you were there when you jumped from it. */
	show: (a: Address, view?: ViewState) => Promise<void>;
}

/**
 * Keeps the address naming what shows, so copying it gives a link that shows the same, and shows what
 * Back and Forward land on. Somewhere else is a new history entry, for Back; the layout changes in
 * place. A jump (Alt+click) is a step too, made by `jump`. Call while a component starts, as it sets
 * up effects.
 */
export function syncAddress(host: AddressHost) {
	/** Holds the app's own path: an entry elsewhere is another page's, though the app shows until that page loads. */
	const app = location.pathname;
	const away = () => location.pathname !== app;
	/** Holds where the current history entry is: going somewhere else is a step Back undoes. */
	let placeNow = placeOf(location.search);
	/** The address was written once since the visit began. */
	let written = false;
	/** Holds where Back or Forward went, while it opens: the address already names it, so it isn't written. */
	let goingTo = $state<string>();
	/**
	 * Marks that Back or Forward just landed: what shows then (the entry's folder, and the file still
	 * open beside it) corrects that entry, never a step of its own. A step would cut off Forward.
	 */
	let landed = false;
	/** Names the pane the last jumps came from, while they come in a row: they share one entry. */
	let jumpingFrom: string | undefined;
	/** Marks a jump opening another document: the address it writes then corrects the jump's entry. */
	let jumpOpening = false;

	$effect(() => {
		const went = () => {
			if (away()) return;
			const to = placeOf(location.search);
			goingTo = to;
			placeNow = to;
			landed = true;
			jumpingFrom = undefined;
			inBackground(
				// SvelteKit sets the entry's state only after it found its route: read now, it is the state left.
				new Promise((done) => setTimeout(done))
					.then(() => host.show(readAddress(location.search), page.state.view))
					.finally(() => {
						goingTo = undefined;
					})
			);
		};
		addEventListener('popstate', went);
		return () => removeEventListener('popstate', went);
	});

	$effect(() => {
		if (!host.ready()) return;
		const search = addressQuery(location.search, host.shown());
		if (goingTo !== undefined || away()) return;
		const settling = landed;
		landed = false;
		if (search === location.search) return;
		const place = placeOf(search);
		// What the visit opened on corrects the address it came with, as does what Back or Forward
		// landed on; only moving on is a step.
		// A jump that opens another document made its step already: the address it lands on corrects it.
		const step = place !== placeNow && written && !settling && !jumpOpening;
		if (step) jumpingFrom = undefined;
		written = true;
		placeNow = place;
		write(`${location.pathname}${search}`, !step);
	});

	/** Holds the writes of a jump while they run: writes asked for meanwhile wait for them, in order. */
	let jumping: Promise<unknown> | undefined;
	/** Runs `go` once the jump's writes before it are done. */
	function afterJump(go: () => Promise<void>) {
		const run = (jumping ?? Promise.resolve()).then(go, go);
		jumping = run;
		inBackground(
			run.finally(() => {
				if (jumping === run) jumping = undefined;
			})
		);
	}
	/** Writes `search` into history with `state`, in place or as a new entry; undefined `search`: the address as it is. */
	const gotoAddress = (
		search: string | undefined,
		state: App.PageState,
		replace: boolean
	) => {
		// A write that waited for a jump's may find the reader gone to another page.
		if (away()) return Promise.resolve();
		return goto(
			// The page's own address with only its query changed: already resolved, and resolve() takes no query.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			`${search ?? `${location.pathname}${location.search}`}${location.hash}`,
			{
				state,
				shallow: true,
				replace
			}
		);
	};
	/** Writes `search` as gotoAddress does: at once, or after a jump's writes still running, with the state then. */
	function write(search: string, replace: boolean) {
		if (jumping) afterJump(() => gotoAddress(search, page.state, replace));
		else inBackground(gotoAddress(search, page.state, replace));
	}

	return {
		/**
		 * Keeps `from`, where you are, in the history entry you are in, and starts a new entry for what
		 * the jump shows: Back returns from it. Jumps in a row from the same pane share that entry, so
		 * Back returns to where the row began. `opening`: the jump opens another document (a file of
		 * files compared), which is part of the jump's step, not a step of its own.
		 */
		jump(from: ViewState, fromPane: string, opening?: Promise<unknown>) {
			if (opening) {
				jumpOpening = true;
				// Until it opened and the address named it.
				inBackground(
					opening
						.then(() => tick())
						.finally(() => {
							jumpOpening = false;
						})
				);
			} else if (jumpingFrom === fromPane) return;
			// What opens is another document: the next jump starts a row of its own.
			jumpingFrom = opening ? undefined : fromPane;
			afterJump(() =>
				gotoAddress(undefined, { ...page.state, view: from }, true)
			);
			afterJump(() => gotoAddress(undefined, {}, false));
		}
	};
}
