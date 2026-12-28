// Reads the open field of a markdown file's text, for specs, its editor loaded before them.
import { beforeAll } from 'vitest';
import '../render/layout.css';

beforeAll(() => import('../render/markdown/live-markdown'));

/** Finds the text of the open field; null where none is open. */
export const openProse = () =>
	document.querySelector<HTMLElement>('.au-prose-field .cm-content');

/** Gives what the open field shows, a line each. */
export const openSource = () =>
	[...openProse()!.querySelectorAll('.cm-line')]
		.map((l) => l.textContent)
		.join('\n');
