import { onTestFinished } from 'vitest';
import { mountViewer } from '../mount.svelte';
import type { TextChange, ViewerDoc, ViewerHost } from '../types';
import { viewerDoc } from './doc-testing';

/**
 * Mounts a viewer over `text` whose host writes each change into it, as a host that saves at once does.
 * With `late`, the host answers a change half that many ms after it is made, and the page shows it after
 * all of them, as VS Code's preview does.
 */
export function editing(
	text: string,
	name = 'stock.csv',
	on = true,
	more: Partial<ViewerDoc> = {},
	late?: number,
	asked: ViewerHost = {}
) {
	const target = document.createElement('div');
	document.body.append(target);
	const changes: Omit<TextChange, 'of'>[] = [];
	const host = { text };
	const v = mountViewer(
		target,
		viewerDoc(text, {
			name,
			editing: on,
			writeText: ({ of, ...c }) => {
				if (of !== host.text) return Promise.resolve('Made on another text.');
				changes.push(c);
				host.text =
					host.text.slice(0, c.start) + c.text + host.text.slice(c.end);
				const shows = () => v.update({ text: host.text });
				if (late === undefined) shows();
				else setTimeout(shows, late);
				return new Promise((done) =>
					late === undefined
						? done(undefined)
						: setTimeout(() => done(undefined), late / 2)
				);
			},
			...more
		}),
		asked
	);
	onTestFinished(async () => {
		await v.destroy();
		target.remove();
	});
	/** Has another program write the file, which the page then shows. */
	const theirs = (to: string) => {
		host.text = to;
		v.update({ text: to });
	};
	return { changes, host, viewer: v, target, theirs };
}
