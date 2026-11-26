/**
 * What a scene of `npm run screenshots` is, and the helpers scenes share: a VS Code of its own,
 * dark, with the examples copied in (the UI tests' harness), and a still taken of it.
 */
import type { Page } from 'playwright';
import {
	withVSCode,
	type Options
} from '../../apps/vscode/ui-tests/harness.ts';
import { annotate, clearAnnotations } from './lib/annotate.mjs';

/** Describes one still of a GIF: the picture and how long it shows. */
export interface Frame {
	png: Buffer;
	holdMs: number;
	/** Crossfades into the next frame over this long; a hard cut without it. */
	fadeMs?: number;
}

export interface Scene {
	/** Names where it is published, from the repository's root: `apps/vscode/media/open-preview.gif`. */
	output: string;
	/** Records it in a window of its own: one PNG, or the frames of a GIF. */
	record(): Promise<Buffer | Frame[]>;
}

/** Describes one callout of the annotation library: what it points at and what it says. */
export type Callout = Parameters<typeof annotate>[1][number];

/** Runs `body` in a VS Code of its own (the UI tests' `withVSCode`) and gives back what it returns. */
export async function inVSCode<T>(
	name: string,
	opts: Options,
	body: (page: Page) => Promise<T>
): Promise<T> {
	let result: T | undefined;
	await withVSCode(`screenshots-${name}`, opts, async ({ page }) => {
		result = await body(page);
	});
	return result as T;
}

/** Screenshots the window with `callouts` drawn over it, then takes them off again. */
export async function still(page: Page, callouts: Callout[] = []) {
	if (callouts.length) await annotate(page, callouts);
	const png = await page.screenshot();
	if (callouts.length) await clearAnnotations(page);
	return png;
}
