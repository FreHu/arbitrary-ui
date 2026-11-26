import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import {
	readVersions,
	releaseNotes,
	tagProblems,
	VERSION_FILES,
	zipFolder
} from '../lib/release.ts';

const dirs: string[] = [];
const tempDir = () => {
	const d = mkdtempSync(join(tmpdir(), 'release-spec-'));
	dirs.push(d);
	return d;
};
afterEach(() => {
	for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const same = (v: string) =>
	Object.fromEntries(VERSION_FILES.map((f) => [f, v]));

describe('tagProblems', () => {
	it('passes a tag every manifest agrees with', () => {
		expect(tagProblems('v1.2.3', same('1.2.3'))).toEqual([]);
	});

	it('names each manifest that holds another version', () => {
		const versions = { ...same('1.2.3'), 'apps/cli/package.json': '1.2.2' };
		expect(tagProblems('v1.2.3', versions)).toEqual([
			'apps/cli/package.json holds 1.2.2, not 1.2.3'
		]);
	});

	it('refuses a tag without v, and a version a store would refuse', () => {
		expect(tagProblems('1.2.3', same('1.2.3'))).toHaveLength(1);
		expect(tagProblems('v1.0.0-beta', same('1.0.0-beta'))[0]).toMatch(
			/three numbers/
		);
	});
});

describe('readVersions', () => {
	it("reads this repository's manifests, all on one version", () => {
		const versions = Object.values(
			readVersions(join(import.meta.dirname, '..', '..'))
		);
		expect(new Set(versions).size).toBe(1);
	});
});

describe('zipFolder', () => {
	it('holds every file at its path inside the folder, and the same files zip the same', () => {
		const dir = tempDir();
		mkdirSync(join(dir, 'sub'));
		writeFileSync(join(dir, 'manifest.json'), '{}');
		writeFileSync(join(dir, 'sub', 'a.js'), 'x');
		const zip = zipFolder(dir);
		expect(Object.keys(unzipSync(zip)).sort()).toEqual([
			'manifest.json',
			'sub/a.js'
		]);
		expect(zipFolder(dir)).toEqual(zip);
	});
});

describe('releaseNotes', () => {
	const changelog =
		'# Changelog\n\n## [Unreleased]\n\n- Charts draw\n\n## [0.2.0] - 2026-12-01\n\n- Tables sort\n';

	it("reads the release's lines from the changelog", () => {
		expect(releaseNotes(changelog, '0.2.0')).toBe('- Tables sort\n');
	});

	it('has none for a version the changelog has not released', () => {
		expect(releaseNotes(changelog, '0.3.0')).toBeUndefined();
	});
});
