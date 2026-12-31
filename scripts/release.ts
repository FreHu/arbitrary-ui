/**
 * Prepares a release of every part: the site, the VS Code extension, the browser extension, the
 * command line and the DeepSeek Harness plugin. `release` and `ship` are run by hand; the release workflow
 * (.github/workflows/release.yml) runs `check`, `pack` and `notes` when dispatched from the tag.
 * See "Releasing" in docs/development.md.
 *
 *   node scripts/release.ts release 0.2.0   # version, commit, then tag: nothing leaves the machine (npm run release -- 0.2.0)
 *   node scripts/release.ts ship            # pushes, waits for the tag's checks, runs the release workflow (npm run ship)
 *   node scripts/release.ts version 0.2.0   # stamps every manifest, adds the version to DeepSeek Harness's plugin index and builds the committed Orca plugin, turns CHANGELOG.md's Unreleased into 0.2.0
 *   node scripts/release.ts tag             # looks for unused code, runs the examples and the specs CI leaves out, then tags the committed version (npm run tag)
 *   node scripts/release.ts check v0.2.0    # fails unless every manifest holds 0.2.0, and CHANGELOG.md and DeepSeek Harness's plugin index list it
 *   node scripts/release.ts orca-check      # fails unless apps/orca/plugin is exactly what this commit builds, no text file of that holds a NUL, and orca-catalog.json lists its version
 *   node scripts/release.ts orca-catalog    # lists HEAD's committed Orca plugin as the newest release in orca-catalog.json (needs the orca CLI)
 *   node scripts/release.ts dsh-index       # writes DeepSeek Harness's plugin index from apps/dsh's manifest and icon
 *   node scripts/release.ts pack            # builds each artifact into release/, with SHA256SUMS.txt
 *   node scripts/release.ts notes v0.2.0    # prints the notes: CHANGELOG.md's lines for 0.2.0
 */
import {
	spawnSync,
	type SpawnSyncOptionsWithStringEncoding
} from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, join } from 'node:path';
import { cutRelease } from '../packages/core/src/changelog/changelog.ts';
import {
	DSH_INDEX,
	dshIndex,
	dshVersions,
	readDshIndex
} from './lib/dsh-index.ts';
import { layOutJson } from './lib/json-layout.ts';
import {
	readVersions,
	releaseNotes,
	shipProblem,
	tagProblems,
	VERSION_FILES,
	versionProblem,
	folderDifferences,
	filesWithNul,
	zipFolder,
	devReloadFiles,
	githubRepo,
	releaseStart
} from './lib/release.ts';
import { repoRoot } from './lib/run.ts';

const out = join(repoRoot, 'release');
const changelogFile = join(repoRoot, 'CHANGELOG.md');
const readChangelog = () => readFileSync(changelogFile, 'utf8');
/** Names the folder the Orca plugin builds into, which git ignores. */
const ORCA_BUILD = 'apps/orca/build';
/** Names the built Orca plugin a release commits: Orca's directory installs it from the tag. */
const ORCA_PLUGIN = 'apps/orca/plugin';
/** Lists the folders `npm run examples` writes to: the examples package's, and each plugin's own. */
const EXAMPLES = [
	'packages/examples/src',
	...readdirSync(join(repoRoot, 'packages'))
		.map((p) => `packages/${p}/src/examples`)
		.filter((dir) => existsSync(join(repoRoot, dir)))
];
/** Lists what a release commits: the version, its changelog, DeepSeek Harness's plugin index, the built Orca plugin, and the examples. */
const RELEASE_FILES = [
	'CHANGELOG.md',
	'package-lock.json',
	...VERSION_FILES,
	DSH_INDEX,
	ORCA_PLUGIN,
	...EXAMPLES
];

/** Returns what stops `tag` from being released: a manifest out of step, no changelog entry, or a plugin index without it. */
function releaseProblems(tag: string): string[] {
	const problems = tagProblems(tag, readVersions(repoRoot));
	if (!problems.length && !releaseNotes(readChangelog(), tag.slice(1)))
		problems.push(`CHANGELOG.md has no lines under ## [${tag.slice(1)}]`);
	if (
		!problems.length
		&& !dshVersions(readDshIndex(repoRoot)).some(
			(v) => v.version === tag.slice(1)
		)
	)
		problems.push(`${DSH_INDEX} doesn't list ${tag.slice(1)}`);
	return problems;
}

/** Runs a command from the repository's root, or exits with its status when it fails. */
function run(command: string, args: string[]) {
	// `npm` and `orca` are .cmd files on Windows, which only a shell runs. The shell gets one command
	// line, not arguments it would join unescaped: none of theirs here holds a space. git and gh run
	// without one, so a commit message keeps its spaces.
	const options: SpawnSyncOptionsWithStringEncoding = {
		cwd: repoRoot,
		stdio: 'inherit',
		encoding: 'utf8'
	};
	const done =
		process.platform === 'win32' && (command === 'npm' || command === 'orca')
			? spawnSync([command, ...args].join(' '), { ...options, shell: true })
			: spawnSync(command, args, options);
	if (done.status !== 0) process.exit(done.status ?? 1);
}

function fail(lines: string[]): never {
	for (const l of lines) console.error(l);
	process.exit(1);
}

function setVersion(version: string) {
	const bad = versionProblem(version);
	if (bad) fail([bad]);
	// Before the manifests: with nothing to release, nothing is written.
	const today = new Date().toLocaleDateString('sv-SE');
	let changelog: string;
	try {
		changelog = cutRelease(readChangelog(), version, today);
	} catch (e) {
		fail([(e as Error).message]);
	}
	writeFileSync(changelogFile, changelog);
	// npm writes the package.json files and package-lock.json together, so `npm ci` still agrees.
	run('npm', [
		'version',
		version,
		'--no-git-tag-version',
		'--allow-same-version',
		'--include-workspace-root',
		'-w',
		'arbitrary-ui-vscode',
		'-w',
		'@arbitrary-ui/chrome',
		'-w',
		'arbitrary-ui',
		'-w',
		'@arbitrary-ui/orca',
		'-w',
		'dsh-arbitrary-ui'
	]);
	// The manifests npm doesn't know: the Chrome extension's and the Orca plugin's.
	for (const file of [
		'apps/chrome/public/manifest.json',
		'apps/orca/plugin-source.json'
	]) {
		const manifest = join(repoRoot, file);
		const text = readFileSync(manifest, 'utf8');
		writeFileSync(
			manifest,
			text.replace(/("version":\s*)"[^"]*"/, `$1"${version}"`)
		);
	}
	// After the manifests: the index takes the version from the plugin's. The site serves it from the
	// tag, so its time is the release's, a little before npm has the version.
	writeDshIndex();
	// The committed Orca plugin carries the version in its built manifest: build it again.
	buildOrca();
	rmSync(join(repoRoot, ORCA_PLUGIN), { recursive: true, force: true });
	cpSync(join(repoRoot, ORCA_BUILD), join(repoRoot, ORCA_PLUGIN), {
		recursive: true
	});
	const problems = releaseProblems(`v${version}`);
	if (problems.length) fail(problems);
	console.log(
		`Every artifact is now ${version}, and CHANGELOG.md lists it under ${today}.`
	);
}

/** Writes DeepSeek Harness's plugin index from the plugin's manifest, whose version it adds when it isn't listed yet. */
function writeDshIndex() {
	const index = dshIndex(
		repoRoot,
		dshVersions(readDshIndex(repoRoot)),
		new Date()
	);
	writeFileSync(
		join(repoRoot, DSH_INDEX),
		`${JSON.stringify(index, null, '\t')}\n`
	);
}

/** Zips a built extension, `apps/chrome/build/<folder>`, into the release, without anything of development's. */
function zipExtension(folder: string, zip: string) {
	const dir = join(repoRoot, 'apps/chrome/build', folder);
	const dev = devReloadFiles(dir);
	if (dev.length)
		fail([`${folder} has the development reloader in ${dev.join(', ')}`]);
	writeFileSync(join(out, zip), zipFolder(dir));
}

function pack() {
	const version = readVersions(repoRoot)['package.json'];
	const problems = releaseProblems(`v${version}`);
	if (problems.length) fail(problems);
	rmSync(out, { recursive: true, force: true });
	mkdirSync(out);

	run('npm', ['run', 'package:vscode']);
	copyFileSync(
		join(repoRoot, `apps/vscode/vsix/arbitrary-ui-vscode-${version}.vsix`),
		join(out, `arbitrary-ui-vscode-${version}.vsix`)
	);

	run('npm', ['run', 'build:extension']);
	zipExtension('extension', `arbitrary-ui-chrome-${version}.zip`);
	run('npm', ['run', 'build:extension:devtools']);
	zipExtension(
		'extension-devtools',
		`arbitrary-ui-chrome-devtools-${version}.zip`
	);

	run('npm', ['run', 'pack:cli']);
	copyFileSync(
		join(repoRoot, `apps/cli/build/arbitrary-ui-${version}.tgz`),
		join(out, `arbitrary-ui-cli-${version}.tgz`)
	);

	run('npm', ['run', 'pack:dsh']);
	copyFileSync(
		join(repoRoot, `apps/dsh/build/dsh-arbitrary-ui-${version}.tgz`),
		join(out, `dsh-arbitrary-ui-${version}.tgz`)
	);

	const files = [
		`arbitrary-ui-vscode-${version}.vsix`,
		`arbitrary-ui-chrome-${version}.zip`,
		`arbitrary-ui-chrome-devtools-${version}.zip`,
		`arbitrary-ui-cli-${version}.tgz`,
		`dsh-arbitrary-ui-${version}.tgz`
	];
	// The format `sha256sum -c` reads.
	const sums = files.map((f) => {
		const hash = createHash('sha256')
			.update(readFileSync(join(out, f)))
			.digest('hex');
		return `${hash}  ${basename(f)}`;
	});
	writeFileSync(join(out, 'SHA256SUMS.txt'), `${sums.join('\n')}\n`);
	console.log(`Packed into ${out}:\n${sums.join('\n')}`);
}

function notes(tag: string) {
	const text = releaseNotes(readChangelog(), tag.replace(/^v/, ''));
	if (!text) fail([`CHANGELOG.md has no lines under ## [${tag.slice(1)}]`]);
	process.stdout.write(text);
}

/** Returns git's output, trimmed, and whether it succeeded. */
function git(...args: string[]) {
	const done = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' });
	return { ok: done.status === 0, out: (done.stdout ?? '').trim() };
}

/** Lists the changes under `paths` that aren't committed, as `git status` words them; empty where there are none. */
const uncommittedIn = (paths: string[]) =>
	git('status', '--porcelain', '--', ...paths).out;

/**
 * Lists what stops a release of `version` as far as CI knows: the commit it starts from hasn't passed there.
 * Asked at the remote `private` where this checkout has one, else at `origin`.
 */
function uncheckedProblems(version: string): string[] {
	const start = releaseStart(
		git('log', '-n', '20', '--format=%x01%H%x02%s%x02', '--name-only')
			.out.split('\x01')
			.slice(1)
			.map((entry) => {
				const [sha, subject, files] = entry.split('\x02');
				return {
					sha,
					subject,
					files: files.trim().split('\n').filter(Boolean)
				};
			}),
		version,
		[...RELEASE_FILES, ORCA_CATALOG]
	);
	const at = ['private', 'origin'].find((r) => git('remote', 'get-url', r).ok);
	const repo = at && githubRepo(git('remote', 'get-url', at).out);
	if (!start || !repo)
		return [
			"Found no commit to start from, or no GitHub remote to ask for CI's pass"
		];
	const asked = spawnSync(
		'gh',
		[
			'api',
			`repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${start.sha}&status=success`,
			'--jq',
			'.total_count'
		],
		{ cwd: repoRoot, encoding: 'utf8' }
	);
	const what = `${start.sha.slice(0, 8)} (${start.subject})`;
	if (asked.status !== 0)
		return [`Couldn't ask ${at} for CI's runs of ${what}: ${asked.stderr}`];
	if (Number(asked.stdout) > 0) return [];
	return [
		`CI hasn't passed on ${what}. Push it to the remote ${at}'s main and wait for its run:`,
		`  git push ${at} ${start.sha.slice(0, 8)}:main`
	];
}

/**
 * Lists the specs that say more on this machine than in CI's runs between releases: those with time
 * limits, which CI skips, and those that compare the translations, which only a release needs whole.
 */
const specsForRelease = () =>
	git(
		'grep',
		'-lE',
		'timing-testing|catalog-testing|VITE_CHECK_TRANSLATIONS',
		'--',
		'*.spec.ts'
	).out.split('\n');

/**
 * Tags the committed version once CI passed on what it was made from and this machine's own checks pass, as
 * `npm run tag`. Pushing the tag and dispatching the release stay separate steps: they are what publish.
 */
function tag() {
	const version = readVersions(repoRoot)['package.json'];
	const name = `v${version}`;
	const problems = [...releaseProblems(name), ...uncheckedProblems(version)];
	// Other sessions' unfinished files may sit in the tree; only the release's own must be committed.
	const uncommitted = uncommittedIn([...RELEASE_FILES, ORCA_CATALOG]);
	if (uncommitted) problems.push(`Commit the release first:\n${uncommitted}`);
	else problems.push(...orcaProblems());
	if (git('rev-parse', '-q', '--verify', `refs/tags/${name}`).ok)
		problems.push(
			`${name} exists already: run version with the next one, or delete the tag`
		);
	if (problems.length) fail(problems);

	// CI has the rest, on the commit this starts from and again on the tag. The quickest goes first.
	run('npm', ['run', 'unused']);
	run('npm', ['run', 'examples']);
	const changed = uncommittedIn(EXAMPLES);
	if (changed)
		fail([
			`npm run examples writes other files than the committed ones. Commit them first:\n${changed}`
		]);
	process.env.VITE_CHECK_TRANSLATIONS = '1';
	run('node', [
		...['scripts/browser-lock.ts', '--wait', '15', '--'],
		...['npm', 'run', 'test:unit', '--', '--run'],
		...specsForRelease()
	]);
	if (!git('tag', name).ok) fail([`git couldn't create ${name}`]);
	console.log(
		[
			`Checks passed. Tagged ${name} on ${git('rev-parse', '--short', 'HEAD').out}.`,
			`Publish it, which pushes, waits for the tag's checks and runs the release:   npm run ship`
		].join('\n')
	);
}

/**
 * Prepares a release on this machine, as `npm run release -- 1.2.3`: stamps the version, commits the
 * release's files, then tags. Nothing leaves the machine.
 */
function release(version: string) {
	// Before anything is written: an older version run again would write its number back into the
	// manifests. A tag on this commit is a release that finished; ship is what's left.
	const name = `v${version}`;
	const tagged = git(
		'rev-parse',
		'-q',
		'--verify',
		`refs/tags/${name}^{commit}`
	);
	if (tagged.ok) {
		if (tagged.out === git('rev-parse', 'HEAD').out) {
			console.log(
				`${name} is tagged on this commit already. Publish it:   npm run ship`
			);
			return;
		}
		fail([
			`${name} exists already: release the next version, or delete the tag`
		]);
	}
	const unchecked = uncheckedProblems(version);
	if (unchecked.length) fail(unchecked);
	// The release commits what is generated there, so nobody's unfinished work may be among it.
	const unfinished = uncommittedIn(EXAMPLES);
	if (unfinished)
		fail([`Commit or restore the changed examples first:\n${unfinished}`]);
	// Each step that is done already is skipped, so a release stopped halfway runs again.
	setVersion(version);
	// An upgraded dependency may write an example differently, such as a Parquet file.
	run('npm', ['run', 'examples']);
	commitIfChanged(`Release ${version}`, RELEASE_FILES);
	// A release entry pins a commit that holds the plugin, so the catalog follows in a commit of its own.
	// Run again after that commit, it is done: written again, it would pin the catalog's own commit.
	if (catalogFirst() !== version) {
		writeOrcaCatalog();
		commitIfChanged(`Orca catalog lists ${version}`, [ORCA_CATALOG]);
	}
	tag();
}

/** Commits `files` as `message` when they changed; says so and goes on when they didn't. */
function commitIfChanged(message: string, files: string[]) {
	run('git', ['add', '--', ...files]);
	if (git('diff', '--cached', '--quiet', '--', ...files).ok) {
		console.log(`Nothing new for "${message}": committed already.`);
		return;
	}
	run('git', ['commit', '-m', message, '--', ...files]);
}

/** Builds the Orca plugin into its gitignored build folder. */
function buildOrca() {
	run('npm', ['run', 'build:orca']);
}

/**
 * Builds the Orca plugin and lists what stops the committed one from being listed. Orca installs the
 * committed folder from the tag, so it must be exactly what this commit builds, and its directory
 * takes no binary file but an image.
 */
function orcaProblems(): string[] {
	buildOrca();
	const differences = folderDifferences(
		join(repoRoot, ORCA_PLUGIN),
		join(repoRoot, ORCA_BUILD)
	);
	const problems = differences.length
		? [
				`${ORCA_PLUGIN} isn't what this commit builds; npm run release copies the build there:`,
				...differences.map((d) => `  ${d}`)
			]
		: [];
	problems.push(
		...filesWithNul(join(repoRoot, ORCA_BUILD)).map(
			(f) =>
				`${ORCA_BUILD}/${f} holds a raw NUL character: Orca's directory reads it as binary`
		)
	);
	const version = readVersions(repoRoot)['package.json'];
	const listed = catalogFirst();
	if (listed !== version)
		problems.push(
			`${ORCA_CATALOG} lists ${listed ?? 'no release'} first, not ${version}: npm run release writes it`
		);
	return problems;
}

/** Names the catalog at the repository's root, through which Orca's directory finds the plugin in its folder. */
const ORCA_CATALOG = 'orca-catalog.json';

/** Returns the version orca-catalog.json lists as the newest release, if any. */
const catalogFirst = (): string | undefined =>
	(
		JSON.parse(readFileSync(join(repoRoot, ORCA_CATALOG), 'utf8')) as {
			plugins: { releases: { version: string }[] }[];
		}
	).plugins[0]?.releases[0]?.version;
/** Holds Orca's limit on the releases one catalog entry lists. */
const ORCA_CATALOG_RELEASES = 32;

/**
 * Lists the committed Orca plugin as the newest release in orca-catalog.json, keeping the earlier ones,
 * as `orca plugin release-entry` describes HEAD's plugin folder: its commit and the hash of its files.
 * The Orca CLI must be on PATH.
 */
function writeOrcaCatalog() {
	// One command line through a shell, as `run` gives npm: orca is a .cmd file on Windows.
	const done = spawnSync(`orca plugin release-entry ${ORCA_PLUGIN} --json`, {
		cwd: repoRoot,
		encoding: 'utf8',
		shell: true
	});
	const answer = JSON.parse(done.stdout || '{}') as {
		ok?: boolean;
		result?: { entry?: Record<string, unknown>; note?: string };
	};
	const entry = answer.result?.entry;
	if (!answer.ok || !entry)
		fail([
			`orca plugin release-entry ${ORCA_PLUGIN} gave no release entry:`,
			answer.result?.note ?? (done.stderr || done.stdout || 'no output')
		]);
	if (answer.result?.note) fail([answer.result.note]);
	const manifest = JSON.parse(
		readFileSync(join(repoRoot, ORCA_PLUGIN, 'orca-plugin.json'), 'utf8')
	) as {
		id: string;
		description: string;
		license: string;
		repository: string;
		homepage: string;
	};
	const release = {
		...entry,
		license: manifest.license,
		repository: manifest.repository,
		homepage: manifest.homepage
	};
	const file = join(repoRoot, ORCA_CATALOG);
	// Orca checks each release's images against the files in the working tree, so an earlier release
	// still listing them fails validation once the images change. Only the newest keeps them.
	const earlier = (() => {
		try {
			const catalog = JSON.parse(readFileSync(file, 'utf8')) as {
				plugins: { releases: { version: string; images?: unknown }[] }[];
			};
			return catalog.plugins[0].releases;
		} catch {
			return [];
		}
	})()
		.filter((r) => r.version !== entry.version)
		.map((r) => {
			const kept = { ...r };
			delete kept.images;
			return kept;
		});
	const owner = 'frehu';
	const catalog = {
		$schema:
			'https://raw.githubusercontent.com/stablyai/orca/main/docs/schemas/plugins/orca-catalog.v2.schema.json',
		catalogVersion: 2,
		name: 'Arbitrary UI',
		owner,
		plugins: [
			{
				id: `${owner}.${manifest.id}`,
				source: {
					kind: 'git',
					url: `${manifest.repository}.git`,
					ref: 'main',
					path: ORCA_PLUGIN
				},
				description: manifest.description,
				categories: ['editors'],
				releases: [release, ...earlier].slice(0, ORCA_CATALOG_RELEASES)
			}
		]
	};
	writeFileSync(file, `${layOutJson(catalog, true)}\n`);
	run('orca', ['plugin', 'validate', ORCA_CATALOG]);
}

/** Waits `ms` without spinning: ship polls GitHub between runs. */
const wait = (ms: number) =>
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Finds the id of a run of `workflow` that `filter` names, waiting while GitHub queues it. */
function findRun(workflow: string, filter: string[]): string {
	for (let tries = 0; tries < 30; tries++) {
		const found = spawnSync(
			'gh',
			[
				'run',
				'list',
				'--workflow',
				workflow,
				...filter,
				'--limit',
				'1',
				'--json',
				'databaseId',
				'--jq',
				'.[0].databaseId'
			],
			{ cwd: repoRoot, encoding: 'utf8' }
		).stdout?.trim();
		if (found) return found;
		wait(5000);
	}
	fail([`No run of ${workflow} showed up for ${filter.join(' ')}`]);
}

/**
 * Publishes the release tagged on HEAD, as `npm run ship`: moves origin's main to it, whatever
 * branch is checked out, and pushes the tag, waits for the tag's checks, then runs the release
 * workflow from the tag and follows it. `extra` goes to `gh workflow run`, such as
 * `-f ovsx-registration-code=<code>`.
 */
function ship(extra: string[]) {
	const name = `v${readVersions(repoRoot)['package.json']}`;
	const sha = git('rev-parse', '-q', '--verify', `refs/tags/${name}^{commit}`);
	// Before the push: from here on, what is tagged gets published.
	const problem = shipProblem(
		name,
		sha.ok ? sha.out : undefined,
		git('rev-parse', 'HEAD').out
	);
	if (problem) fail([problem]);
	run('git', ['push', 'origin', 'HEAD:refs/heads/main', name]);
	console.log(`Waiting for ${name}'s checks…`);
	// By the tag's name too: main's push of the same commit has a run that checks nothing.
	const checks = findRun('ci.yml', [
		'--event',
		'push',
		'--branch',
		name,
		'--commit',
		sha.out
	]);
	run('gh', ['run', 'watch', checks, '--exit-status']);
	const before = new Date().toISOString();
	run('gh', ['workflow', 'run', 'release.yml', '--ref', name, ...extra]);
	const released = findRun('release.yml', [
		'--event',
		'workflow_dispatch',
		'--branch',
		name,
		'--created',
		`>=${before}`
	]);
	run('gh', ['run', 'watch', released, '--exit-status']);
	console.log(`Released ${name}.`);
}

const [command, arg] = process.argv.slice(2);
if (command === 'version' && arg) setVersion(arg);
else if (command === 'release' && arg) release(arg);
else if (command === 'ship') ship(process.argv.slice(3));
else if (command === 'tag') tag();
else if (command === 'check' && arg) {
	const problems = releaseProblems(arg);
	if (problems.length) fail(problems);
	console.log(
		`${arg} matches every artifact's version, and CHANGELOG.md lists it.`
	);
} else if (command === 'orca-check') {
	const problems = orcaProblems();
	if (problems.length) fail(problems);
	console.log(
		`${ORCA_PLUGIN} is what this commit builds, and ${ORCA_CATALOG} lists it.`
	);
} else if (command === 'orca-catalog') writeOrcaCatalog();
else if (command === 'dsh-index') writeDshIndex();
else if (command === 'pack') pack();
else if (command === 'notes' && arg) notes(arg);
else
	fail([
		'Usage: node scripts/release.ts release <1.2.3> | ship [gh workflow run options] | version <1.2.3> | tag | check <v1.2.3> | orca-check | orca-catalog | dsh-index | pack | notes <v1.2.3>'
	]);
