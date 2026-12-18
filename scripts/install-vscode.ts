/**
 * Runs `npm run install:vscode`: packs the VS Code extension (it builds first) and installs the .vsix
 * into the VS Code on this machine, over any copy already there. Reload VS Code's windows after.
 *
 *   node scripts/install-vscode.ts
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot, runInRepo } from './lib/run.ts';

const vsixDir = join(repoRoot, 'apps', 'vscode', 'vsix');

runInRepo('npm run package:vscode');

const newest = readdirSync(vsixDir)
	.filter((f) => f.endsWith('.vsix'))
	.map((f) => join(vsixDir, f))
	.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
if (!newest) {
	console.error(`No .vsix in ${vsixDir}`);
	process.exit(1);
}

runInRepo(`code --install-extension "${newest}" --force`);
console.log(
	`Installed ${newest}. Run "Developer: Reload Window" in open VS Code windows to use it.`
);
