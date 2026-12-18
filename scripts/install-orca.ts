/**
 * Runs `npm run install:orca`: builds the Orca plugin into `apps/orca/build` and loads it into the
 * Orca app on this machine as a development plugin (approving its fingerprint if Orca asks).
 *
 *   node scripts/install-orca.ts
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { repoRoot, runInRepo } from './lib/run.ts';

const pluginDir = join('apps', 'orca', 'build');

runInRepo('npm run build:orca');

const load = spawnSync(`orca plugin dev load "${pluginDir}"`, {
	cwd: repoRoot,
	encoding: 'utf8',
	shell: true
});
if (load.stdout) process.stdout.write(load.stdout);
if (load.stderr) process.stderr.write(load.stderr);
if (load.status === 0) process.exit(0);

const output = `${load.stdout ?? ''}\n${load.stderr ?? ''}`;
const fingerprint = /Fingerprint:\s*(ap1-[0-9a-f]+)/i.exec(output)?.[1];
if (!fingerprint) process.exit(load.status ?? 1);

runInRepo(`orca plugin dev load "${pluginDir}" --approve ${fingerprint}`);
