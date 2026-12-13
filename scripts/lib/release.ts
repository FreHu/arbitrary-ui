/**
 * What a release needs that isn't a build: the files that carry its version, the check that a tag
 * matches them, the zip of an unpacked extension and the release notes from CHANGELOG.md, whose
 * format `apps/web/src/web/changelog/changelog.ts` reads and writes. `scripts/release.ts` runs
 * them; the release workflow (.github/workflows/release.yml) runs that.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { zipSync, type Zippable } from 'fflate';
import { parseChangelog } from '../../apps/web/src/web/changelog/changelog.ts';

/** Lists the files whose `version` every artifact of a release is stamped with. */
export const VERSION_FILES = [
	'package.json',
	'apps/vscode/package.json',
	'apps/chrome/package.json',
	'apps/chrome/public/manifest.json',
	'apps/cli/package.json',
	'apps/orca/package.json',
	'apps/orca/orca-plugin.json'
] as const;

/**
 * Matches the versions every store takes: three numbers. The Chrome Web Store reads up to four
 * numbers and no suffix, and the VS Code Marketplace refuses a semver pre-release like `1.0.0-beta`.
 */
const VERSION = /^\d+\.\d+\.\d+$/;

/** Returns why `version` can't be a release's version, or undefined when it can. */
export function versionProblem(version: string): string | undefined {
	if (!VERSION.test(version))
		return `${version} isn't three numbers (1.2.3): the stores take no other form`;
}

/** Reads the version each of VERSION_FILES holds, keyed by the file. */
export function readVersions(root: string): Record<string, string> {
	return Object.fromEntries(
		VERSION_FILES.map((f) => {
			const json = JSON.parse(readFileSync(join(root, f), 'utf8')) as {
				version?: string;
			};
			return [f, json.version ?? '(none)'];
		})
	);
}

/**
 * Returns what stops `tag` from being released from these versions: a tag that isn't `v` and a
 * version, or a file that holds another version. Empty when the tag can be released.
 */
export function tagProblems(
	tag: string,
	versions: Record<string, string>
): string[] {
	if (!tag.startsWith('v')) return [`${tag} doesn't start with v`];
	const version = tag.slice(1);
	const bad = versionProblem(version);
	if (bad) return [bad];
	return Object.entries(versions)
		.filter(([, v]) => v !== version)
		.map(([file, v]) => `${file} holds ${v}, not ${version}`);
}

/**
 * Zips every file under `dir` with paths relative to it, as the Chrome Web Store takes an
 * extension. Each entry carries the same date, so the same files make the same zip.
 */
export function zipFolder(dir: string): Uint8Array {
	const files: Zippable = {};
	const walk = (d: string) => {
		for (const name of readdirSync(d).sort()) {
			const path = join(d, name);
			if (statSync(path).isDirectory()) walk(path);
			else files[relative(dir, path).split(sep).join('/')] = readFileSync(path);
		}
	};
	walk(dir);
	return zipSync(files, { level: 9, mtime: new Date('2020-01-01T00:00:00Z') });
}

/**
 * Returns release `version`'s notes: what CHANGELOG.md lists under its heading. Undefined when
 * the changelog has no such release, or nothing under it.
 */
export function releaseNotes(
	changelog: string,
	version: string
): string | undefined {
	const entry = parseChangelog(changelog).find((e) => e.version === version);
	return entry && `${entry.markdown}\n`;
}
