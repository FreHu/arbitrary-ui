import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { parse } from 'yaml';
import { afterEach, describe, expect, it } from 'vitest';
import {
	readVersions,
	releaseNotes,
	shipProblem,
	tagProblems,
	folderDifferences,
	filesWithNul,
	VERSION_FILES,
	zipFolder,
	githubRepo,
	releaseStart,
	devReloadFiles
} from '../lib/release.ts';
import { escapeNuls } from '../vite-common.ts';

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

describe('shipProblem', () => {
	const tagged = '1111111111111111111111111111111111111111';
	const later = '2222222222222222222222222222222222222222';

	it('ships on the tagged commit, a second time too', () => {
		expect(shipProblem('v1.2.3', tagged, tagged)).toBeUndefined();
	});

	it('refuses once commits came after the tag', () => {
		expect(shipProblem('v1.2.3', tagged, later)).toBe(
			'v1.2.3 is tagged on 11111111, and commits came after it (HEAD is 22222222): run npm run release -- <version> first'
		);
	});

	it('refuses a version that has no tag', () => {
		expect(shipProblem('v1.2.3', undefined, later)).toBe(
			"v1.2.3 isn't tagged: run npm run release -- <version> first"
		);
	});
});

describe('releaseStart', () => {
	const own = ['CHANGELOG.md', 'package.json', 'apps/orca/plugin'];
	const work = { sha: 'c', subject: 'A fix', files: ['a.ts'] };
	const release = {
		sha: 'b',
		subject: 'Release 1.2.3',
		files: ['CHANGELOG.md', 'apps/orca/plugin/index.js']
	};

	it('is the newest commit, or the one below the release’s own', () => {
		expect(releaseStart([work], '1.2.3', own)).toBe(work);
		expect(releaseStart([release, work], '1.2.3', own)).toBe(work);
	});

	it('is a commit that only calls itself the release, or touches the same files', () => {
		const more = { ...release, files: [...release.files, 'a.ts'] };
		expect(releaseStart([more, work], '1.2.3', own)).toBe(more);
		const bump = { ...release, subject: 'Svelte 5.60' };
		expect(releaseStart([bump, work], '1.2.3', own)).toBe(bump);
	});
});

it('githubRepo reads a remote’s address, over HTTPS or SSH', () => {
	for (const url of [
		'https://github.com/someone/thing',
		'https://github.com/someone/thing.git',
		'git@github.com:someone/thing.git'
	])
		expect(githubRepo(url)).toBe('someone/thing');
	expect(githubRepo('D:/elsewhere')).toBeUndefined();
});

describe('readVersions', () => {
	it("reads this repository's manifests, all on one version", () => {
		const versions = Object.values(
			readVersions(join(import.meta.dirname, '..', '..'))
		);
		expect(new Set(versions).size).toBe(1);
	});

	it('names the repository npm checks the command line package against', () => {
		// A public repository's npm publish carries provenance, which npm refuses unless the
		// package's repository matches the one that built it.
		const cli = JSON.parse(
			readFileSync(
				join(import.meta.dirname, '..', '..', 'apps/cli/package.json'),
				'utf8'
			)
		) as { repository?: { url?: string } };
		expect(cli.repository?.url).toBe(
			'git+https://github.com/FreHu/arbitrary-ui.git'
		);
	});

	it('names the repository npm checks the DeepSeek Harness plugin against', () => {
		const dsh = JSON.parse(
			readFileSync(
				join(import.meta.dirname, '..', '..', 'apps/dsh/package.json'),
				'utf8'
			)
		) as { repository?: { url?: string } };
		expect(dsh.repository?.url).toBe(
			'git+https://github.com/FreHu/arbitrary-ui.git'
		);
	});
});

describe('the release workflow', () => {
	interface Job {
		if?: string;
		needs?: string;
		environment?: string;
		outputs?: Record<string, string>;
		permissions: Record<string, string>;
		steps: { uses?: string; with?: Record<string, unknown> }[];
	}
	const { jobs } = parse(
		readFileSync(
			join(import.meta.dirname, '../../.github/workflows/release.yml'),
			'utf8'
		)
	) as { jobs: Record<string, Job> };
	const stores = Object.entries(jobs).filter(
		([, job]) => job.permissions['id-token'] === 'write'
	);

	it('gives each store a job of its own, switched by the site job', () => {
		expect(stores.map(([id]) => id)).toEqual(
			Object.keys(jobs.site.outputs ?? {})
		);
		for (const [id, job] of stores) {
			expect(job.needs, id).toBe('site');
			expect(job.if, id).toBe(`\${{ needs.site.outputs.${id} == 'true' }}`);
		}
	});

	it('writes and signs in only from the environment the stores trust', () => {
		for (const [id, job] of Object.entries(jobs))
			if (Object.values(job.permissions).includes('write'))
				expect(job.environment, id).toBe('release');
		for (const [id, job] of stores)
			expect(job.permissions, id).toEqual({
				contents: 'read',
				'id-token': 'write'
			});
	});

	it('restores no dependency cache', () => {
		for (const [id, job] of Object.entries(jobs))
			for (const { uses = '', with: options } of job.steps) {
				expect(uses, id).not.toMatch(/^actions\/cache/);
				if (uses.startsWith('actions/setup-node'))
					expect(options, id).toMatchObject({
						'package-manager-cache': false
					});
			}
	});
});

describe('devReloadFiles', () => {
	it('finds the development reloader, and whatever loads it', () => {
		const dir = tempDir();
		writeFileSync(join(dir, 'dev-reload.js'), '');
		writeFileSync(join(dir, 'panel.html'), '<script src="./dev-reload.js">');
		writeFileSync(
			join(dir, 'background.js'),
			"importScripts('dev-reload.js');"
		);
		writeFileSync(join(dir, 'relay.js'), 'chrome.runtime.connect();');
		expect(devReloadFiles(dir)).toEqual([
			'background.js',
			'dev-reload.js',
			'panel.html'
		]);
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

/** Writes `files` into a new folder, each at its path. */
const folder = (files: Record<string, string>) => {
	const dir = tempDir();
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(join(dir, path, '..'), { recursive: true });
		writeFileSync(join(dir, path), text);
	}
	return dir;
};

describe('filesWithNul', () => {
	it('names each text file that holds a raw NUL, and no image', () => {
		const plugin = folder({
			'editor/aui.js': 'a\0b',
			'editor/aui.css': 'a',
			'README.md': '\0',
			'assets/shot.PNG': '\0'
		});
		expect(filesWithNul(plugin)).toEqual(['README.md', 'editor/aui.js']);
	});
});

describe('escapeNuls', () => {
	/** Runs `expression` as a script would. */
	const value = (expression: string) =>
		new Function(`const a = 'a'; return ${expression};`)() as unknown;

	it('leaves no raw NUL, and every value as it was', () => {
		for (const expression of [
			'`${a}\0${a}`',
			// A digit follows the NUL: after `\0` it would read as an octal escape.
			'`${a}\x001`',
			"'\0' + 1",
			'/a\0b/.test(`a\0b`)',
			// A backslash of its own before the NUL, and an escaped backslash before it.
			"'\\\0'",
			"'\\\\\0'"
		]) {
			const escaped = escapeNuls(expression);
			expect(escaped, expression).not.toContain('\0');
			expect(value(escaped), expression).toEqual(value(expression));
		}
	});
});

describe('folderDifferences', () => {
	it('finds none between a folder and its copy', () => {
		const files = { 'orca-plugin.json': '{}', 'editor/aui.js': 'x' };
		expect(folderDifferences(folder(files), folder(files))).toEqual([]);
	});

	it('names each file changed, missing or extra', () => {
		const committed = folder({ 'a.js': 'x', 'old.js': 'x', 'sub/b.js': 'x' });
		const built = folder({ 'a.js': 'y', 'new.js': 'x', 'sub/b.js': 'x' });
		expect(folderDifferences(committed, built)).toEqual([
			'a.js differs from the build',
			'new.js is built but not committed',
			'old.js is committed but not built'
		]);
	});

	it('reads a folder that is not there as empty', () => {
		expect(
			folderDifferences(join(tempDir(), 'none'), folder({ 'a.js': 'x' }))
		).toEqual(['a.js is built but not committed']);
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
