import { appendFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseAui } from '../../packages/core/src/infer/aui.ts';
import {
	longestFiles,
	scopeOf,
	testRunLine,
	type FileRun
} from '../lib/run-log-reporter.ts';
import {
	appendRun,
	readRuns,
	RUN_LOG,
	runContext,
	watchSleep
} from '../lib/run-log.ts';

const context = {
	time: '2026-12-21T20:00:00.000Z',
	commit: 'abc1234',
	dirty: false,
	machine: 'pc' as const
};

/** Makes a file of a fake run: `tests` states, ran from `start` for `ms`. */
const file = (over: Partial<FileRun>): FileRun => ({
	project: 'core',
	file: 'packages/core/src/a.spec.ts',
	browser: false,
	start: 0,
	ms: 100,
	setup: 1,
	import: 10,
	environment: 2,
	prepare: 3,
	tests: 80,
	states: ['passed'],
	...over
});

describe('a test run’s line', () => {
	const files = [
		file({ start: 1000, ms: 300 }),
		file({
			file: 'packages/core/src/b.spec.ts',
			start: 1100,
			ms: 500,
			states: ['passed', 'skipped']
		}),
		file({
			project: 'cli',
			file: 'apps/cli/src/c.spec.ts',
			start: 1200,
			ms: 200
		}),
		file({
			project: 'browser',
			file: 'packages/viewer/src/d.svelte.spec.ts',
			browser: true,
			start: 2000,
			ms: 900,
			states: ['passed', 'failed']
		})
	];
	const line = testRunLine(files, 3456.7, 'full', context);

	it('times each phase from its first start to its last end, and each project by its files', () => {
		expect(line.parts).toEqual({ node: 600, browser: 900 });
		expect(line.projects).toEqual({ core: 800, cli: 200, browser: 900 });
		expect(line.wallMs).toBe(3457);
	});

	it('counts the tests, says the run failed, and lists the slowest files first', () => {
		expect(line.counts).toEqual({ passed: 4, failed: 1, skipped: 1 });
		expect(line.ok).toBe(false);
		expect(line.slowest?.map((s) => s.ms)).toEqual([900, 500, 300, 200]);
		expect(line.split).toEqual({
			environment: 8,
			prepare: 12,
			setup: 4,
			import: 40,
			tests: 320
		});
	});

	it('says a run failed where something broke outside its tests', () => {
		expect(testRunLine([], 100, 'full', context).ok).toBe(true);
		expect(testRunLine([], 100, 'full', context, 1).ok).toBe(false);
	});

	it('names the file each phase waits for, how long it was before, and one to split', () => {
		expect(
			longestFiles(files, {
				slowest: [
					{ file: 'packages/core/src/b.spec.ts', project: 'core', ms: 400 }
				]
			})
		).toEqual([
			'Node specs: 0.6 s. The longest file: packages/core/src/b.spec.ts, 0.5 s, 0.4 s last time. The run waits for it alone: split it.',
			'Browser specs: 0.9 s. The longest file: packages/viewer/src/d.svelte.spec.ts, 0.9 s. The run waits for it alone: split it.'
		]);
		const shared = [0, 500, 1000].map((start) => file({ start, ms: 500 }));
		expect(longestFiles(shared)).toEqual([
			'Node specs: 1.5 s. The longest file: packages/core/src/a.spec.ts, 0.5 s.'
		]);
	});

	it('says what of the suite ran', () => {
		expect(scopeOf(['--run'])).toBe('full');
		expect(scopeOf(['run', '--project', 'browser', 'packages/viewer'])).toBe(
			'--project browser packages/viewer'
		);
	});
});

describe('the run log', () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('appends a line a run', () => {
		const to = join(mkdtempSync(join(tmpdir(), 'run-log-')), 'runs.ndjson');
		const run = testRunLine([file({})], 100, 'full', context);
		appendRun(run, false, to);
		appendRun({ ...run, kind: 'lint', parts: { eslint: 50 } }, false, to);
		const said = vi.spyOn(console, 'warn').mockReturnValue();
		appendRun({ ...run, wallMs: 15_216_265 }, true, to);
		expect(said).toHaveBeenCalledOnce();
		// What a machine that went down in the middle of a line leaves.
		appendFileSync(to, `${'\0'.repeat(9)}\n{"time":"2026\n`);
		appendRun({ ...run, kind: 'check' }, false, to);
		expect(readRuns(to)).toMatchObject([
			{ kind: 'test', scope: 'full', machine: 'pc' },
			{ kind: 'lint', scope: 'full', machine: 'pc' },
			{ kind: 'check', scope: 'full', machine: 'pc' }
		]);
		expect(readRuns(join(to, 'none'))).toEqual([]);
	});

	it('names the machine as the PC or CI', () => {
		expect(runContext({}).machine).toBe('pc');
		expect(runContext({ CI: 'true' }).machine).toBe('ci');
	});

	it('knows a run the machine slept through from a busy one', () => {
		vi.useFakeTimers();
		let at = 0;
		const run = (pauses: number[]) => {
			const slept = watchSleep(() => at);
			for (const ms of pauses) {
				at += ms;
				vi.advanceTimersByTime(5_000);
			}
			return slept();
		};
		expect(run([5_000, 5_200, 30_000, 5_000])).toBe(false);
		expect(run([5_000, 15_000_000, 5_000])).toBe(true);
		// Asleep after the last look.
		const slept = watchSleep(() => at);
		at += 15_000_000;
		expect(slept()).toBe(true);
	});

	it('has an aui file beside it that reads without a problem', () => {
		const aui = readFileSync(join(RUN_LOG, '..', 'runs.aui.json'), 'utf8');
		const { errors, auiOptions } = parseAui(aui, 'en');
		expect(errors).toEqual([]);
		expect(auiOptions.$?.columns?.slice(0, 5)).toEqual([
			'time',
			'kind',
			'scope',
			'wallMs',
			'ok'
		]);
	});
});
