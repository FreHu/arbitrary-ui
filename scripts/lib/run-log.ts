// Keeps a line for every run of the tests, the lint and the type check: how long it took, on which
// machine and commit, and where the time went. `run-log/runs.ndjson` at the repository's root,
// ignored by git; `run-log/runs.aui.json` beside it charts it in Arbitrary UI (docs/testing.md).
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { join } from 'node:path';

export const RUN_LOG = join(
	import.meta.dirname,
	'..',
	'..',
	'run-log',
	'runs.ndjson'
);

/** Names what ran: the test suite, the lint, the fast lint, or the type check. */
export type RunKind = 'test' | 'lint' | 'lint:fast' | 'check';

/** Holds one run's line. Times are in milliseconds. */
export interface RunLine {
	time: string;
	kind: RunKind;
	/** Says what of it ran: `full`, or the projects, files and filters given. */
	scope: string;
	commit: string;
	/** Says the working tree had changes not committed: the commit alone doesn't make the code. */
	dirty: boolean;
	/** Names the machine in one word, to split the chart by: `ci`, else its CPU and core count. */
	machine: string;
	cpu: string;
	cores: number;
	os: string;
	/** Names the CI runner, on CI. */
	runner?: string;
	wallMs: number;
	ok: boolean;
	/** Holds the parts' own times: a lint's prettier and eslint, a test run's node and browser phases. */
	parts: Record<string, number>;
	/** Holds, for tests, each project's files' times added up. */
	projects?: Record<string, number>;
	/** Holds, for tests, Vitest's split of the files' time: setup, import, environment, tests. */
	split?: Record<string, number>;
	counts?: { passed: number; failed: number; skipped: number };
	/** Lists the slowest files, the slowest first. */
	slowest?: { file: string; project: string; ms: number }[];
}

/** Runs git in the repository, or answers '' where it can't (no git, not a checkout). */
function git(...args: string[]) {
	try {
		return execFileSync('git', args, {
			cwd: join(import.meta.dirname, '..', '..'),
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		}).trim();
	} catch {
		return '';
	}
}

/** Describes where and on what a run happens: the parts of a line every kind of run shares. */
export function runContext(env: NodeJS.ProcessEnv = process.env) {
	const cpu = cpus()[0]?.model.trim() ?? 'unknown';
	const cores = cpus().length;
	const ci = !!env.CI;
	return {
		time: new Date().toISOString(),
		commit: git('rev-parse', '--short', 'HEAD'),
		dirty: git('status', '--porcelain').length > 0,
		machine: ci ? 'ci' : `${cpu} ×${cores}`,
		cpu,
		cores,
		os: `${platform()} ${release()}`,
		...(ci && {
			runner: [env.RUNNER_OS, env.RUNNER_NAME].filter(Boolean).join(' ') || 'ci'
		})
	};
}

/** Appends `line` to the log; a run that can't write it still passes. */
export function appendRun(run: RunLine, file = RUN_LOG) {
	// What the chart beside the log colors by: the same command on the same machine, over time.
	const line = { ...run, series: `${run.kind} ${run.scope} · ${run.machine}` };
	try {
		mkdirSync(join(file, '..'), { recursive: true });
		appendFileSync(file, `${JSON.stringify(line)}\n`);
	} catch (e) {
		console.warn(`Couldn't log the run's time in ${file}: ${String(e)}`);
	}
}
