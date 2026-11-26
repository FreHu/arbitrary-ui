/**
 * Runs `npm run install:vscode`: packs the VS Code extension (it builds first) and installs the .vsix
 * into the VS Code on this machine, over any copy already there. Reload VS Code's windows after.
 *
 *   node scripts/install-vscode.ts
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const vsixDir = join(root, 'apps', 'vscode', 'vsix');

function run(commandLine: string) {
	// Runs through a shell because `npm` and `code` are .cmd files on Windows. One string, because
	// Node deprecates passing an args array together with `shell`.
	const done = spawnSync(commandLine, {
		cwd: root,
		stdio: 'inherit',
		shell: true
	});
	if (done.status !== 0) process.exit(done.status ?? 1);
}

run('npm run package:vscode');

const newest = readdirSync(vsixDir)
	.filter((f) => f.endsWith('.vsix'))
	.map((f) => join(vsixDir, f))
	.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
if (!newest) {
	console.error(`No .vsix in ${vsixDir}`);
	process.exit(1);
}

run(`code --install-extension "${newest}" --force`);
console.log(
	`Installed ${newest}. Run "Developer: Reload Window" in open VS Code windows to use it.`
);
