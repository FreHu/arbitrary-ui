import { save } from '@arbitrary-ui/core/input/storage';
import { LAYOUT_STORE } from './pane-layout.ts';

/** Describes the layout as it is kept: what each pane shows, whether they're stacked, the first one's height. */
export interface KeptLayout {
	panes: string;
	stacked: string;
	rows: string;
}

/**
 * Keeps each part of the layout once the reader changes it, not before: a reader who never chose
 * gets the default the app has on their next visit, not the one it had on their first. A layout
 * a link opened with (`fromLink`) is kept only once the reader changes it, and then whole, as it
 * shows: what they arranged comes back, not half of it over the rest of their old choice.
 * Call it where effects may start: a component's script, or an effect root.
 */
export function keepLayout(shown: () => KeptLayout, fromLink: boolean) {
	let was: KeptLayout | undefined;
	let linked = fromLink;
	$effect(() => {
		const now = shown();
		if (was) {
			const arranged = now.panes !== was.panes || now.stacked !== was.stacked;
			const whole = linked && arranged;
			if (whole) linked = false;
			for (const k of ['panes', 'stacked', 'rows'] as const)
				if (now[k] !== was[k] || (whole && k !== 'rows'))
					save(LAYOUT_STORE[k], now[k]);
		}
		was = now;
	});
}
