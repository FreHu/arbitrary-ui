import { onTestFinished } from 'vitest';
import { mountViewer } from '../mount.svelte';
import type { TextChange, ViewerDoc, ViewerHost } from '../types';
import { viewerDoc } from './doc-testing';
import { writeTyped } from '../render/open-fields';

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

/**
 * Mounts a viewer whose host takes what is typed into its document as the reader pauses and shows no new text while a
 * field is open, as the file's own tab in VS Code does. `late`: it answers that many ms after it was asked.
 */
export function draftHost(text: string, name: string, late: number) {
	const target = document.createElement('div');
	document.body.append(target);
	let now = text;
	let saved = text;
	/** Holds the texts undo goes back to, the last one last. */
	let undoes: string[] = [];
	let live = false;
	const show = () => v.update({ text: now });
	const after = <T>(answer: T) =>
		late
			? new Promise<T>((done) => setTimeout(() => done(answer), late))
			: Promise.resolve(answer);
	const v = mountViewer(
		target,
		viewerDoc(text, {
			name,
			editing: true,
			asTyped: { settled: show },
			writeText: async (c) => {
				await after(undefined);
				if (c.over && !live) return 'Nothing to take the place of.';
				const base = c.over ? undoes.at(-1) : now;
				if (c.of !== base) return 'Made on another text.';
				if (c.over) undoes.pop();
				now = c.of.slice(0, c.start) + c.text + c.of.slice(c.end);
				if (c.text !== c.was) undoes.push(c.of);
				live = !!c.live;
				if (!c.live && c.text !== c.was) setTimeout(show, late);
				return after(undefined);
			}
		}),
		{}
	);
	onTestFinished(async () => {
		await v.destroy();
		target.remove();
	});
	return {
		text: () => now,
		saved: () => saved,
		undoes: () => undoes,
		show,
		/** Has the open fields write what is typed, then saves, as Ctrl+S does. */
		save: async () => {
			await writeTyped({ stay: true });
			saved = now;
		},
		/** Has another program change the text, which the page then shows. */
		theirs: (to: string) => {
			now = to;
			undoes = [];
			live = false;
			show();
		}
	};
}
