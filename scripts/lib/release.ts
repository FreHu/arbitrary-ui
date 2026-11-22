/**
 * What a release needs that isn't a build: the files that carry its version, the check that a tag
 * matches them, the zip of an unpacked extension and the release notes. `scripts/release.ts` runs
 * them; the release workflow (.github/workflows/release.yml) runs that.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { zipSync, type Zippable } from 'fflate';

/** Lists the files whose `version` every artifact of a release is stamped with. */
export const VERSION_FILES = [
	'package.json',
	'apps/vscode/package.json',
	'apps/chrome/package.json',
	'apps/chrome/public/manifest.json',
	'apps/cli/package.json'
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
 * Writes a release's notes in markdown: one bullet per commit subject since the previous release,
 * since a subject is worded as what a reader now sees (see AGENTS.md, "Commits"). The first
 * release lists none: every commit ever made says nothing a reader can use.
 */
export function releaseNotes(
	subjects: string[],
	previousTag: string | undefined
): string {
	if (!previousTag) return 'The first release.\n';
	const bullets = subjects.map((s) => `- ${s}`);
	return [
		`Since ${previousTag}:`,
		'',
		...(bullets.length ? bullets : ['- No changes.']),
		''
	].join('\n');
}
