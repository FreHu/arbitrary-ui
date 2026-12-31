/**
 * Runs npm audit (`npm run audit`) on each lockfile, less the advisories someone has reviewed and found not to apply
 * here (audit-reviewed.json, each with why). Fails on any other; says which reviewed ones
 * npm no longer reports, so the list can shed them.
 *
 *   node scripts/audit.ts
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './lib/run.ts';

interface Reviewed {
	package: string;
	/** Gives why it doesn't apply here: what the advisory needs, and what this repo does instead. */
	why: string;
	/** Gives when it was reviewed (YYYY-MM-DD): a new release of the package is a reason to look again. */
	reviewed: string;
}

interface Advisory {
	id: string;
	package: string;
	severity: string;
	range: string;
	title: string;
	url: string;
}

const reviewed = JSON.parse(
	readFileSync(join(repoRoot, 'audit-reviewed.json'), 'utf8')
) as Record<string, Reviewed>;

/** Lists the folders with a lockfile: the repository's, and what the release's Open VSX job installs. */
const LOCKED = ['.', '.github/ovsx'];

/** Returns what npm audit reports for the lockfile in `folder`, by package. */
function audit(folder: string) {
	// npm audit exits non-zero whenever it finds anything: its JSON says what.
	// One command line through the shell, which finds npm on Windows too (npm.cmd).
	const run = spawnSync('npm audit --json', {
		cwd: join(repoRoot, folder),
		encoding: 'utf8',
		shell: true
	});
	const report = JSON.parse(run.stdout || '{}') as {
		vulnerabilities?: Record<
			string,
			{ via: (string | Record<string, string>)[] }
		>;
	};
	// Without the list, npm failed (no network, say): that is no clean report.
	if (!report.vulnerabilities) {
		console.error(run.stderr || run.stdout || 'npm audit printed nothing');
		process.exit(2);
	}
	return Object.entries(report.vulnerabilities);
}

/** Holds each advisory once: npm lists one under the package it's in, and names that package from every package depending on it. */
const advisories = new Map<string, Advisory>();
for (const [name, v] of LOCKED.flatMap(audit))
	for (const via of v.via)
		if (typeof via === 'object') {
			const id = via.url.split('/').pop()!;
			advisories.set(id, {
				id,
				package: name,
				severity: via.severity,
				range: via.range,
				title: via.title,
				url: via.url
			});
		}

const fresh = [...advisories.values()].filter((a) => !reviewed[a.id]);
const known = [...advisories.values()].filter((a) => reviewed[a.id]);
const gone = Object.keys(reviewed).filter((id) => !advisories.has(id));

for (const a of known)
	console.log(`reviewed  ${a.id}  ${a.package}  ${a.severity}`);
for (const id of gone)
	console.log(
		`no longer reported: ${id} (${reviewed[id].package}); drop it from audit-reviewed.json`
	);
for (const a of fresh)
	console.log(
		`\nNEW  ${a.severity}  ${a.package} ${a.range}\n     ${a.title}\n     ${a.url}`
	);
console.log(
	`\n${advisories.size} advisories: ${known.length} reviewed, ${fresh.length} new`
);
if (fresh.length)
	console.log(
		'Upgrade past each new one, or review it and add it to audit-reviewed.json with why it does not apply.'
	);
process.exitCode = fresh.length ? 1 : 0;
