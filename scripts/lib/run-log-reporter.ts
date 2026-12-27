// Logs every test run's line in the run log (run-log.ts): wall time, the node and browser phases, each
// project's time, Vitest's split of it, the counts and the slowest files. A full run ends with the file each
// phase waits for. Wired into vitest.config.ts.
import { relative } from 'node:path';
import type { Reporter, TestModule, Vitest } from 'vitest/node';
import {
	appendRun,
	readRuns,
	runContext,
	watchSleep,
	type RunLine
} from './run-log.ts';

/** Describes one spec file as it ran, what a run's line is made of. */
export interface FileRun {
	project: string;
	file: string;
	/** Says it ran in the browser project, whose phase follows the node projects'. */
	browser: boolean;
	/** Says when it started (ms since the epoch) and how long it took; unset for a file that didn't run. */
	start?: number;
	ms: number;
	setup: number;
	import: number;
	environment: number;
	prepare: number;
	tests: number;
	states: ('passed' | 'failed' | 'skipped')[];
}

/** Limits the slowest files a line lists. */
const SLOWEST = 10;

const round = (n: number) => Math.round(n);

/** Finds how long the files of a phase took, from the first start to the last end. */
function phase(files: FileRun[]): number | undefined {
	const ran = files.filter((f) => f.start !== undefined);
	if (!ran.length) return undefined;
	const first = Math.min(...ran.map((f) => f.start!));
	const last = Math.max(...ran.map((f) => f.start! + f.ms));
	return round(last - first);
}

/** Says what a vitest command line ran: `full` for every project with no filter, else its arguments. */
export function scopeOf(args: readonly string[]): string {
	const given = args.filter((a) => a !== 'run' && a !== '--run');
	return given.length ? given.join(' ') : 'full';
}

/**
 * Builds a test run's line from its files; `context` is where and on what it ran (runContext), and
 * `errors` counts what broke outside the tests, such as a browser that never answered.
 */
export function testRunLine(
	files: readonly FileRun[],
	wallMs: number,
	scope: string,
	context: ReturnType<typeof runContext>,
	errors = 0
): RunLine {
	const sum = (pick: (f: FileRun) => number) =>
		round(files.reduce((n, f) => n + pick(f), 0));
	const projects: Record<string, number> = {};
	for (const f of files)
		projects[f.project] = (projects[f.project] ?? 0) + f.ms;
	for (const p of Object.keys(projects)) projects[p] = round(projects[p]);
	const states = files.flatMap((f) => f.states);
	const count = (s: FileRun['states'][number]) =>
		states.filter((x) => x === s).length;
	const parts: Record<string, number> = {};
	const node = phase(files.filter((f) => !f.browser));
	const browser = phase(files.filter((f) => f.browser));
	if (node !== undefined) parts.node = node;
	if (browser !== undefined) parts.browser = browser;
	return {
		...context,
		kind: 'test',
		scope,
		wallMs: round(wallMs),
		ok: count('failed') === 0 && !errors,
		parts,
		projects,
		split: {
			environment: sum((f) => f.environment),
			prepare: sum((f) => f.prepare),
			setup: sum((f) => f.setup),
			import: sum((f) => f.import),
			tests: sum((f) => f.tests)
		},
		counts: {
			passed: count('passed'),
			failed: count('failed'),
			skipped: count('skipped')
		},
		slowest: [...files]
			.sort((a, b) => b.ms - a.ms)
			.slice(0, SLOWEST)
			.map((f) => ({ file: f.file, project: f.project, ms: round(f.ms) }))
	};
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Sets the share of a phase one file may take before the run asks to split it. */
const TOO_LONG = 2 / 3;

/**
 * Says, a line per phase, which file it waits for, as one file runs on one worker: a file as long as its
 * phase is the wait itself. `before` is the last full run that passed, to see a file grow.
 */
export function longestFiles(
	files: readonly FileRun[],
	before?: Pick<RunLine, 'slowest'>
): string[] {
	return [false, true].flatMap((browser) => {
		const own = files.filter((f) => f.browser === browser);
		const took = phase(own);
		if (!took) return [];
		const longest = own.reduce((a, b) => (b.ms > a.ms ? b : a));
		const was = before?.slowest?.find((s) => s.file === longest.file)?.ms;
		const last = was === undefined ? '' : `, ${seconds(was)} last time`;
		const split =
			longest.ms > took * TOO_LONG
				? ' The run waits for it alone: split it.'
				: '';
		return [
			`${browser ? 'Browser' : 'Node'} specs: ${seconds(took)}. The longest file: ${longest.file}, ${seconds(longest.ms)}${last}.${split}`
		];
	});
}

/**
 * Reads what a test module tells of its run; `end` is when the reporter saw it end. Its time is
 * Vitest's own parts of it added up, its environment and import included, so it started that long
 * before its end: Vitest says when a file started running its tests, after its imports.
 */
function fileRun(
	m: TestModule,
	root: string,
	end: number | undefined
): FileRun {
	const d = m.diagnostic();
	const states = [...m.children.allTests()].map((t) => {
		const s = t.result().state;
		return s === 'passed' || s === 'failed' ? s : 'skipped';
	});
	const ms =
		d.environmentSetupDuration
		+ d.prepareDuration
		+ d.setupDuration
		+ d.collectDuration
		+ d.duration;
	return {
		project: m.project.name,
		file: relative(root, m.moduleId).replaceAll('\\', '/'),
		browser: m.project.config.browser.enabled,
		start: end === undefined ? undefined : end - ms,
		ms,
		setup: d.setupDuration,
		import: d.collectDuration,
		environment: d.environmentSetupDuration,
		prepare: d.prepareDuration,
		tests: d.duration,
		states
	};
}

/** Appends a line to the run log at the end of each run; not in watch mode, which reruns on every save. */
export default class RunLogReporter implements Reporter {
	#vitest?: Vitest;
	#start = performance.now();
	#slept = watchSleep();
	/** Holds when each file ended, by its id: Vitest doesn't say. */
	readonly #ends = new Map<string, number>();

	onInit(vitest: Vitest) {
		this.#vitest = vitest;
		this.#start = performance.now();
		this.#slept();
		this.#slept = watchSleep();
	}

	onTestModuleEnd(m: TestModule) {
		this.#ends.set(m.moduleId, Date.now());
	}

	onTestRunEnd(modules: readonly TestModule[], errors: readonly unknown[]) {
		const v = this.#vitest;
		if (!v || v.config.watch) return;
		const root = v.config.root;
		const files = modules.map((m) =>
			fileRun(m, root, this.#ends.get(m.moduleId))
		);
		const scope = scopeOf(process.argv.slice(2));
		if (scope === 'full')
			for (const said of longestFiles(
				files,
				readRuns().findLast(
					(r) => r.kind === 'test' && r.scope === 'full' && r.ok
				)
			))
				console.log(said);
		appendRun(
			testRunLine(
				files,
				performance.now() - this.#start,
				scope,
				runContext(),
				errors.length
			),
			this.#slept()
		);
	}
}
