import { goto } from '$app/navigation';
import { page } from '$app/state';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import {
	addressQuery,
	placeOf,
	readAddress,
	type Address,
	type Shown
} from './address.ts';

/** Says what the address follows and how it is followed back. */
export interface AddressHost {
	/** Says what shows is settled enough to name: until the remembered folders list, a folder has no name. */
	ready: () => boolean;
	/** Says what shows, for the address to name. */
	shown: () => Shown;
	/** Shows what an address names, when Back or Forward lands on it. */
	show: (a: Address) => Promise<void>;
}

/**
 * Keeps the address naming what shows, so copying it gives a link that shows the same, and shows what
 * Back and Forward land on. Somewhere else is a new history entry, for Back; the layout changes in
 * place. Call while a component starts, as it sets up effects.
 */
export function syncAddress(host: AddressHost) {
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

	$effect(() => {
		const went = () => {
			const to = placeOf(location.search);
			goingTo = to;
			placeNow = to;
			landed = true;
			inBackground(
				host.show(readAddress(location.search)).finally(() => {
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
		if (goingTo !== undefined) return;
		const settling = landed;
		landed = false;
		if (search === location.search) return;
		const place = placeOf(search);
		// What the visit opened on corrects the address it came with, as does what Back or Forward
		// landed on; only moving on is a step.
		const step = place !== placeNow && written && !settling;
		written = true;
		placeNow = place;
		inBackground(
			// The page's own address with only its query changed: already resolved, and resolve() takes no query.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			goto(`${location.pathname}${search}${location.hash}`, {
				state: page.state,
				shallow: true,
				replace: !step
			})
		);
	});
}
