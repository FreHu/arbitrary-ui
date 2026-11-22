/**
 * Prepares a release of the VS Code extension, the browser extension and the command line. The
 * release workflow (.github/workflows/release.yml) runs `check`, `pack` and `notes` on a pushed
 * `v*` tag; `version` is run by hand before tagging. See "Releasing" in docs/development.md.
 *
 *   node scripts/release.ts version 0.2.0   # stamps every artifact's manifest with 0.2.0
 *   node scripts/release.ts check v0.2.0    # fails unless every manifest holds 0.2.0
 *   node scripts/release.ts pack            # builds each artifact into release/, with SHA256SUMS.txt
 *   node scripts/release.ts notes v0.2.0    # prints the notes: commit subjects since the last tag
 */
import {
	spawnSync,
	type SpawnSyncOptionsWithStringEncoding
} from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	copyFileSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, join } from 'node:path';
import {
	readVersions,
	releaseNotes,
	tagProblems,
	versionProblem,
	zipFolder
} from './lib/release.ts';

const root = join(import.meta.dirname, '..');
const out = join(root, 'release');

/** Runs a command from the repository's root and returns its output, or exits with its status. */
function run(command: string, args: string[], capture = false): string {
	// `npm` is a .cmd file on Windows, which only a shell runs. The shell gets one command line,
	// not arguments it would join unescaped; none of the arguments here holds a space.
	const options: SpawnSyncOptionsWithStringEncoding = {
		cwd: root,
		stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
		encoding: 'utf8'
	};
	const done =
		process.platform === 'win32'
			? spawnSync([command, ...args].join(' '), { ...options, shell: true })
			: spawnSync(command, args, options);
	if (done.status !== 0) process.exit(done.status ?? 1);
	return done.stdout ?? '';
}

function fail(lines: string[]): never {
	for (const l of lines) console.error(l);
	process.exit(1);
}

function setVersion(version: string) {
	const bad = versionProblem(version);
	if (bad) fail([bad]);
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
		'arbitrary-ui-cli'
	]);
	const manifest = join(root, 'apps/chrome/public/manifest.json');
	const text = readFileSync(manifest, 'utf8');
	writeFileSync(
		manifest,
		text.replace(/("version":\s*)"[^"]*"/, `$1"${version}"`)
	);
	const problems = tagProblems(`v${version}`, readVersions(root));
	if (problems.length) fail(problems);
	console.log(
		`Every artifact is now ${version}. Commit, then tag v${version} and push the tag.`
	);
}

function pack() {
	const version = readVersions(root)['package.json'];
	const problems = tagProblems(`v${version}`, readVersions(root));
	if (problems.length) fail(problems);
	rmSync(out, { recursive: true, force: true });
	mkdirSync(out);

	run('npm', ['run', 'package:vscode']);
	copyFileSync(
		join(root, `apps/vscode/vsix/arbitrary-ui-vscode-${version}.vsix`),
		join(out, `arbitrary-ui-vscode-${version}.vsix`)
	);

	run('npm', ['run', 'build:extension']);
	writeFileSync(
		join(out, `arbitrary-ui-chrome-${version}.zip`),
		zipFolder(join(root, 'apps/chrome/build/extension'))
	);
	run('npm', ['run', 'build:extension:devtools']);
	writeFileSync(
		join(out, `arbitrary-ui-chrome-devtools-${version}.zip`),
		zipFolder(join(root, 'apps/chrome/build/extension-devtools'))
	);

	run('npm', ['run', 'pack:cli']);
	copyFileSync(
		join(root, `apps/cli/build/arbitrary-ui-cli-${version}.tgz`),
		join(out, `arbitrary-ui-cli-${version}.tgz`)
	);

	const files = [
		`arbitrary-ui-vscode-${version}.vsix`,
		`arbitrary-ui-chrome-${version}.zip`,
		`arbitrary-ui-chrome-devtools-${version}.zip`,
		`arbitrary-ui-cli-${version}.tgz`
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
	// The newest v* tag reachable before this one; none for the first release.
	const previous = spawnSync(
		'git',
		['describe', '--tags', '--abbrev=0', '--match', 'v*', `${tag}^`],
		{ cwd: root, encoding: 'utf8' }
	);
	const previousTag =
		previous.status === 0 ? previous.stdout.trim() : undefined;
	const subjects = previousTag
		? run(
				'git',
				['log', '--no-merges', '--format=%s', `${previousTag}..${tag}`],
				true
			)
				.split('\n')
				.filter(Boolean)
		: [];
	process.stdout.write(releaseNotes(subjects, previousTag));
}

const [command, arg] = process.argv.slice(2);
if (command === 'version' && arg) setVersion(arg);
else if (command === 'check' && arg) {
	const problems = tagProblems(arg, readVersions(root));
	if (problems.length) fail(problems);
	console.log(`${arg} matches every artifact's version.`);
} else if (command === 'pack') pack();
else if (command === 'notes' && arg) notes(arg);
else
	fail([
		'Usage: node scripts/release.ts version <1.2.3> | check <v1.2.3> | pack | notes <v1.2.3>'
	]);
