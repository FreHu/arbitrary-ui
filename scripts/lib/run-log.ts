// Keeps a line for every run of the tests, the lint and the type check: how long it took, on the PC or
// CI and on which commit, and where the time went. `run-log/runs.ndjson` at the repository's root,
// ignored by git; `run-log/runs.aui.json` beside it says how Arbitrary UI shows it (docs/testing.md).
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const RUN_LOG = join(
	import.meta.dirname,
	'..',
	'..',
	'run-log',
	'runs.ndjson'
);

/** Names what ran: the test suite, the lint, or the type check. */
export type RunKind = 'test' | 'lint' | 'check';

/** Holds one run's line. Times are in milliseconds. */
export interface RunLine {
	time: string;
	kind: RunKind;
	/** Says what of it ran: `full`, or the projects, files and filters given. */
	scope: string;
	commit: string;
	/** Says the working tree had changes not committed: the commit alone doesn't make the code. */
	dirty: boolean;
	/** Says where it ran: the maintainer's PC, or GitHub's CI. */
	machine: 'pc' | 'ci';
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

/**
 * Reads the log's lines, the oldest first; none where there is no log. A line that isn't JSON is left out: a
 * machine that went down in the middle of one leaves zeros in its place.
 */
export function readRuns(file = RUN_LOG): RunLine[] {
	let text: string;
	try {
		text = readFileSync(file, 'utf8');
	} catch {
		return [];
	}
	return text.split('\n').flatMap((line) => {
		try {
			return [JSON.parse(line.replaceAll('\0', '')) as RunLine];
		} catch {
			return [];
		}
	});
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
	const ci = !!env.CI;
	return {
		time: new Date().toISOString(),
		commit: git('rev-parse', '--short', 'HEAD'),
		dirty: git('status', '--porcelain').length > 0,
		machine: ci ? ('ci' as const) : ('pc' as const),
		...(ci && {
			runner: [env.RUNNER_OS, env.RUNNER_NAME].filter(Boolean).join(' ') || 'ci'
		})
	};
}

/** Sets how often the clock is looked at during a run, and how late a look may be before the machine must have slept. */
const LOOK_MS = 5_000;
const ASLEEP_MS = 60_000;

/**
 * Watches the clock during a run. The function it returns stops it and tells whether the machine slept
 * meanwhile: a look that comes a minute late or more. The parts of such a run are as stretched as its
 * wall time, so comparing those wouldn't tell.
 */
export function watchSleep(now: () => number = Date.now): () => boolean {
	let last = now();
	let slept = false;
	const look = () => {
		const at = now();
		slept ||= at - last > LOOK_MS + ASLEEP_MS;
		last = at;
	};
	const timer = setInterval(look, LOOK_MS);
	timer.unref();
	return () => {
		clearInterval(timer);
		look();
		return slept;
	};
}

/**
 * Appends `line` to the log; a run that can't write it still passes. One the machine slept through is
 * left out: its times say nothing.
 */
export function appendRun(run: RunLine, slept: boolean, file = RUN_LOG) {
	if (slept) {
		console.warn("The machine slept during this run: its time isn't logged.");
		return;
	}
	try {
		mkdirSync(join(file, '..'), { recursive: true });
		appendFileSync(file, `${JSON.stringify(run)}\n`);
	} catch (e) {
		console.warn(`Couldn't log the run's time in ${file}: ${String(e)}`);
	}
}
