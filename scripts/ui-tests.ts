/**
 * Builds the VS Code extension and runs the UI tests of the files named, in a real VS Code. Without a name it
 * says what each file covers and runs nothing: all of them take minutes, and a change touches one or two.
 *
 *   npm run test:vscode -- editing typing
 *   npm run test:vscode -- editing --test-name-pattern="Ctrl.Z"
 *   npm run test:vscode -- --all
 *   npm run test:vscode -- --docker editing      on Linux in a container, with no window on the screen
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pickedUiTests, uiTests } from './lib/ui-tests.ts';
import { uiTestsInDocker } from './lib/ui-tests-docker.ts';

const args = process.argv.slice(2);
const inDocker = args.includes('--docker');

const files = uiTests();
const { picked, unknown, flags } = pickedUiTests(
	args.filter((a) => a !== '--docker'),
	files.map((f) => f.name)
);
if (!picked.length || unknown.length) {
	if (unknown.length) console.log(`No UI tests named ${unknown.join(', ')}.\n`);
	console.log(
		'Name the files whose area you changed: npm run test:vscode -- editing\n'
	);
	const width = Math.max(...files.map((f) => f.name.length));
	for (const { name, covers } of files)
		console.log(`  ${name.padEnd(width)}  ${covers ?? ''}`);
	process.exit(1);
}

if (inDocker) process.exit(uiTestsInDocker([...picked, ...flags]));

/** Runs npm in the extension's folder, and stops with its exit code where it fails. */
function npm(...args: string[]) {
	const { status } = spawnSync('npm', args, {
		cwd: join(import.meta.dirname, '..', 'apps', 'vscode'),
		stdio: 'inherit',
		shell: true
	});
	if (status) process.exit(status);
}
npm('run', 'build');
npm(
	'run',
	'test:ui:run',
	'--',
	...flags.map((f) => JSON.stringify(f)),
	...picked.map((f) => `ui-tests/${f}.uitest.ts`)
);
