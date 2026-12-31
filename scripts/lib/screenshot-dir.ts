import { join } from 'node:path';
import { repoRoot } from './run.ts';

/**
 * Holds the screenshots and recordings that scripts and UI tests write for looking at, one
 * folder per script or test file. Git ignores it.
 */
export const SCREENSHOTS = join(repoRoot, 'screenshots');

/** Gives the path of `screenshots/<name>`; the caller makes the folder. */
export function screenshotDir(name: string): string {
	return join(SCREENSHOTS, name);
}
