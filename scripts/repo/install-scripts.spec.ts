/**
 * Keeps CI and a release, where the runner can publish, to what the repository names: a workflow
 * installs from a lockfile with dependencies' install scripts off (.github/actions/install), and a
 * dependency that brings such a script is read here before anyone relies on it working without.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tracked } from './tracked-files.ts';
import { repoRoot } from '../lib/run.ts';

const read = (file: string) => readFileSync(path.join(repoRoot, file), 'utf8');

/** Lists the dependencies whose install script has been read, and why nothing here needs it to run. */
const READ: Record<string, string> = {
	'@vscode/vsce-sign':
		'copies the signing binary into the package, which vsce runs only when given a signing option (--signTool, --signaturePath, --sigzipPath)',
	fsevents: 'installs on macOS alone, where no workflow installs'
};

describe('install scripts', () => {
	it('come with no dependency unread', () => {
		const locks = tracked.filter((file) =>
			/(^|\/)package-lock\.json$/.test(file)
		);
		expect(locks).toContain('.github/ovsx/package-lock.json');
		const unread = locks
			.flatMap((file) => {
				const lock = JSON.parse(read(file)) as {
					packages: Record<string, { hasInstallScript?: boolean }>;
				};
				return Object.entries(lock.packages);
			})
			.filter(([at, p]) => p.hasInstallScript && at.includes('node_modules/'))
			.map(([at]) => at.split('node_modules/').at(-1)!)
			.filter((name) => !(name in READ));
		expect(
			unread,
			'read the script: CI and the release install without running it (.github/actions/install)'
		).toEqual([]);
	});

	it('stay off, and a lockfile names every version, wherever a workflow installs', () => {
		const installs = tracked
			.filter((file) => /^\.github\/.*\.ya?ml$/.test(file))
			.flatMap((file) =>
				read(file)
					.split('\n')
					.filter((line) => !line.trimStart().startsWith('#'))
					.filter((line) => /\bnpm (ci|i|install)\b/.test(line))
					.map((line) => `${file}: ${line.trim()}`)
			);
		expect(installs.length).toBeGreaterThan(0);
		expect(
			installs.filter((l) => !/\bnpm ci --ignore-scripts\b/.test(l))
		).toEqual([]);
	});
});
