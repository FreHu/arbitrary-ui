import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAui } from '../../packages/core/src/infer/aui.ts';
import { scopeOf, testRunLine, type FileRun } from '../lib/run-log-reporter.ts';
import { appendRun, RUN_LOG } from '../lib/run-log.ts';

const context = {
	time: '2026-12-21T20:00:00.000Z',
	commit: 'abc1234',
	dirty: false,
	machine: 'Test CPU ×4',
	cpu: 'Test CPU',
	cores: 4,
	os: 'test 1'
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

	it('says what of the suite ran', () => {
		expect(scopeOf(['--run'])).toBe('full');
		expect(scopeOf(['run', '--project', 'browser', 'packages/viewer'])).toBe(
			'--project browser packages/viewer'
		);
	});
});

describe('the run log', () => {
	it('appends a line a run, with the series its chart colors by', () => {
		const to = join(mkdtempSync(join(tmpdir(), 'run-log-')), 'runs.ndjson');
		const run = testRunLine([file({})], 100, 'full', context);
		appendRun(run, to);
		appendRun({ ...run, kind: 'lint', parts: { eslint: 50 } }, to);
		const lines = readFileSync(to, 'utf8')
			.trim()
			.split('\n')
			.map((l) => JSON.parse(l) as { kind: string; series: string });
		expect(lines.map((l) => l.kind)).toEqual(['test', 'lint']);
		expect(lines[0].series).toBe('test full · Test CPU ×4');
	});

	it('has an aui file beside it that reads without a problem', () => {
		const aui = readFileSync(join(RUN_LOG, '..', 'runs.aui.json'), 'utf8');
		const { errors, auiOptions } = parseAui(aui, 'en');
		expect(errors).toEqual([]);
		expect(auiOptions.$?.scatter).toBeTruthy();
	});
});
