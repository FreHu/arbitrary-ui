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
	/** Tells where you are in the panes now, for Back and Forward to return to. */
	view: () => ViewState;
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
	/** The address named what shows once since the visit began: written so, or right as the visit came with it. */
	let named = false;
	/** Holds where Back or Forward went, while it opens: the address already names it, so it isn't written. */
	let goingTo = $state<string>();
	/** Counts the times Back or Forward was pressed. */
	let goings = 0;
	/**
	 * Marks that Back or Forward just landed: what shows then (the entry's folder, and the file still
	 * open beside it) corrects that entry, never a step of its own. A step would cut off Forward.
	 */
	let landed = false;
	/** Names the pane the last jumps came from, while they come in a row: they share one entry. */
	let jumpingFrom: string | undefined;
	/** Marks a jump opening another document: the address it writes then corrects the jump's entry. */
	let jumpOpening = false;

	/** Holds where you were in the entries of jumps as Back or Forward left them, by their `step`: an entry left can't be written. */
	// Read as Back or Forward lands, never drawn from: not state.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const leftAt = new Map<string, ViewState>();
	/** Names the entry you are in, where a jump left or made it: `page.state` may be the next one's as Back or Forward is heard. */
	let stepNow: string | undefined;
	/** Holds where you were as a file began to open that may yet stay shut: the step it makes keeps it. */
	let leaving: ViewState | undefined;
	/** Gives the entry you are in a name to keep its view by, and keeps `view` in it. */
	const keptHere = (view: ViewState): App.PageState => {
		const step = page.state.step ?? crypto.randomUUID();
		leftAt.delete(step);
		return { view, step };
	};

	$effect(() => {
		const went = () => {
			if (away()) return;
			// The document of the entry left still shows; not while another is on its way.
			if (stepNow && goingTo === undefined) leftAt.set(stepNow, host.view());
			stepNow = undefined;
			const to = placeOf(location.search);
			const going = ++goings;
			goingTo = to;
			placeNow = to;
			landed = true;
			jumpingFrom = undefined;
			inBackground(
				// SvelteKit sets the entry's state only after it found its route: read now, it is the state left.
				new Promise((done) => setTimeout(done))
					.then(() => {
						const a = readAddress(location.search);
						const { view, step } = page.state;
						stepNow = step;
						// After a refresh what was left is forgotten: the layout, which the address names, still holds.
						const layout = step && a.panes ? { panes: a.panes } : undefined;
						return host.show(a, (step && leftAt.get(step)) || view || layout);
					})
					.finally(() => {
						// Forward pressed while Back still opens: that one is on its way yet.
						if (going === goings) goingTo = undefined;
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
		const first = !named;
		named = true;
		if (search === location.search) return;
		const place = placeOf(search);
		// What the visit opened on corrects the address it came with, as does what Back or Forward
		// landed on; only moving on is a step.
		// A jump that opens another document made its step already: the address it lands on corrects it.
		// A file opened from a view to return to is one even where the visit's own address needed no correction.
		const step =
			place !== placeNow && (!first || !!leaving) && !settling && !jumpOpening;
		if (step) jumpingFrom = undefined;
		// Another place has nothing of the view kept for the one before it, in an entry of its own or in the same.
		const state = place === placeNow || jumpOpening ? undefined : {};
		placeNow = place;
		const to = `${location.pathname}${search}`;
		if (step && leaving) {
			const from = keptHere(leaving);
			leaving = undefined;
			afterJump(() => gotoAddress(undefined, from, true));
			afterJump(() => gotoAddress(to, { step: crypto.randomUUID() }, false));
		} else write(to, !step, state);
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
		stepNow = state.step;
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
	function write(search: string, replace: boolean, state?: App.PageState) {
		const go = () => gotoAddress(search, state ?? page.state, replace);
		if (jumping) afterJump(go);
		else inBackground(go());
	}

	/** Keeps `from` in the entry you are in, and starts a new one (jump). */
	function stepFrom(from: ViewState) {
		const here = keptHere(from);
		afterJump(() => gotoAddress(undefined, here, true));
		afterJump(() =>
			gotoAddress(undefined, { step: crypto.randomUUID() }, false)
		);
	}

	return {
		/**
		 * Runs `open`, which opens a file from where you are or, where the reader chooses to stay, doesn't. The step it
		 * makes is made once it shows, and keeps where you were, so Back returns there. `open` resolves to whether it opened.
		 */
		async opening(open: () => Promise<boolean>): Promise<boolean> {
			const from = host.view();
			leaving = from;
			try {
				if (!(await open())) return false;
				await tick();
				// The address didn't change, as for a link to the document itself: a step all the same.
				if (
					leaving === from
					&& placeOf(addressQuery(location.search, host.shown())) === placeNow
				) {
					leaving = undefined;
					jumpingFrom = undefined;
					stepFrom(from);
				}
				return true;
			} catch (e) {
				leaving = undefined;
				throw e;
			} finally {
				// One still to be named, its folder not listed yet, makes its step then.
				if (host.ready()) leaving = undefined;
			}
		},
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
			stepFrom(from);
		}
	};
}
