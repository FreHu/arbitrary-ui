/**
 * What a release needs that isn't a build: the files that carry its version, the check that a tag
 * matches them, the zip of an unpacked extension and the release notes from CHANGELOG.md, whose
 * format `packages/core/src/changelog/changelog.ts` reads and writes. `scripts/release.ts` runs
 * them; the release workflow (.github/workflows/release.yml) runs that.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { zipSync, type Zippable } from 'fflate';
import { parseChangelog } from '../../packages/core/src/changelog/changelog.ts';

/** Lists the files whose `version` every artifact of a release is stamped with. */
export const VERSION_FILES = [
	'package.json',
	'apps/vscode/package.json',
	'apps/chrome/package.json',
	'apps/chrome/public/manifest.json',
	'apps/cli/package.json',
	'apps/dsh/package.json',
	'apps/orca/package.json',
	'apps/orca/plugin-source.json',
	// The built plugin Orca installs from a tag, committed by the release.
	'apps/orca/plugin/orca-plugin.json'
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
 * Returns what stops `name`'s release from shipping at commit `head`: no tag, or a tag on another
 * commit, which would publish a release that lacks what HEAD holds. `tagged` is the commit the tag
 * names, if there is one. Undefined on the tagged commit, however often ship ran there.
 */
export function shipProblem(
	name: string,
	tagged: string | undefined,
	head: string
): string | undefined {
	const next = 'run npm run release -- <version> first';
	if (!tagged) return `${name} isn't tagged: ${next}`;
	if (tagged !== head)
		return `${name} is tagged on ${tagged.slice(0, 8)}, and commits came after it (HEAD is ${head.slice(0, 8)}): ${next}`;
}

/** Describes a commit: its hash, its subject and the files it changed. */
export interface Commit {
	sha: string;
	subject: string;
	files: readonly string[];
}

/**
 * Finds the commit a release of `version` starts from: the newest of `commits` (newest first) that isn't
 * the release's own, as those are there already where a release stopped halfway runs again. `own` lists
 * the files a release commits.
 */
export function releaseStart(
	commits: readonly Commit[],
	version: string,
	own: readonly string[]
): Commit | undefined {
	const subjects = [`Release ${version}`, `Orca catalog lists ${version}`];
	return commits.find(
		({ subject, files }) =>
			!subjects.includes(subject)
			|| !files.every((f) => own.some((o) => f === o || f.startsWith(`${o}/`)))
	);
}

/** Finds the GitHub repository, `owner/name`, that a remote's address names. */
export const githubRepo = (url: string): string | undefined =>
	/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url)?.[1];

/**
 * Zips every file under `dir` with paths relative to it, as the Chrome Web Store takes an
 * extension. Each entry carries the same date, so the same files make the same zip.
 */
export function zipFolder(dir: string): Uint8Array {
	const files: Zippable = filesIn(dir);
	return zipSync(files, { level: 9, mtime: new Date('2020-01-01T00:00:00Z') });
}

/**
 * Lists the files of a built extension that are the reloader of `npm run dev:extension`, or load
 * it: a release's zip holds none.
 */
export function devReloadFiles(dir: string): string[] {
	return Object.entries(filesIn(dir))
		.filter(
			([name, bytes]) =>
				name.endsWith('dev-reload.js')
				|| Buffer.from(bytes).includes('dev-reload.js')
		)
		.map(([name]) => name);
}

/** Reads every file under `dir`, keyed by its path from there with `/` between folders. */
function filesIn(dir: string): Record<string, Uint8Array> {
	const files: Record<string, Uint8Array> = {};
	const walk = (d: string) => {
		for (const name of readdirSync(d).sort()) {
			const path = join(d, name);
			if (statSync(path).isDirectory()) walk(path);
			else files[relative(dir, path).split(sep).join('/')] = readFileSync(path);
		}
	};
	if (existsSync(dir)) walk(dir);
	return files;
}

/**
 * Lists how folder `committed` differs from `built`: each file missing, extra or changed. Empty
 * when the committed Orca plugin is exactly what this commit builds.
 */
export function folderDifferences(committed: string, built: string): string[] {
	const was = filesIn(committed);
	const now = filesIn(built);
	return [...new Set([...Object.keys(was), ...Object.keys(now)])]
		.sort()
		.flatMap((f) => {
			if (!(f in was)) return [`${f} is built but not committed`];
			if (!(f in now)) return [`${f} is committed but not built`];
			return Buffer.compare(was[f], now[f])
				? [`${f} differs from the build`]
				: [];
		});
}

/** Matches the files that are binary by their kind: a plugin listing's images. */
const IMAGE = /\.(png|jpe?g|gif|webp|ico)$/i;

/**
 * Lists the text files under `dir` that hold a raw NUL character. Orca's directory reads such a
 * file as binary and doesn't list the plugin.
 */
export function filesWithNul(dir: string): string[] {
	return Object.entries(filesIn(dir))
		.filter(([file, bytes]) => !IMAGE.test(file) && bytes.includes(0))
		.map(([file]) => file);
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
