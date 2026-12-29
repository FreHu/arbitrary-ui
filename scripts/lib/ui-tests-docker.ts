// Runs the VS Code UI tests in a container, on a display nobody sees: Linux and xvfb, as a CI runner has.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { screenshotDir } from './screenshot-dir.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const IMAGE = 'arbitrary-ui-ui-tests';

/** Builds the image where it is missing or old, runs `scripts/ui-tests.ts` with `args` in it, and gives its exit code. */
export function uiTestsInDocker(args: readonly string[]): number {
	const docker = (...words: string[]) => {
		const { status, error } = spawnSync('docker', words, { stdio: 'inherit' });
		if (error) console.log(`Docker didn't start: ${error.message}`);
		return status ?? 1;
	};
	const folder = join(ROOT, 'scripts', 'docker');
	const built = docker(
		...['build', '-q', '-t', IMAGE, '-f', join(folder, 'Dockerfile'), folder]
	);
	if (built) return built;
	const results = screenshotDir('vscode-ui-tests-docker');
	mkdirSync(results, { recursive: true });
	return docker(
		...['run', '--rm', '--init'],
		// Docker gives 64 MB, too little for VS Code's pages.
		'--shm-size=1g',
		...['-v', `${ROOT}:/src:ro`, '-v', `${results}:/results`],
		// VS Code and npm's packages, kept from run to run.
		...['-v', `${IMAGE}-vscode:/cache`, '-v', `${IMAGE}-npm:/root/.npm`],
		...(process.env.UI_VIDEO ? ['-e', 'UI_VIDEO=1'] : []),
		...[IMAGE, 'sh', '/src/scripts/docker/ui-tests.sh', ...args]
	);
}
