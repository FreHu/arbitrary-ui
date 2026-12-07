// Runs a measurement scenario: a reader's visit as steps, each timed until the next painted frame,
// with the page's longest freeze and its memory after it. Writes every run as NDJSON and prints one
// table, so a run can be compared with an earlier one (`aui diff`) or one host with another.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, CDPSession, Page } from 'playwright';
import { longTasks, openApp, painted, throttleCpu } from './app.ts';
import { summary } from './stats.ts';

/** Holds what a step acts on. */
export interface Visit {
	page: Page;
	cdp: CDPSession;
}

export interface Step {
	name: string;
	/**
	 * Acts and waits for its own end condition; the harness then waits for the next painted frame.
	 * Returns `{ ms }` when it times itself (from an event inside the page, say).
	 */
	run: (visit: Visit) => Promise<void | { ms: number }>;
	/** Says the step is only a pause before a memory reading: no time is reported for it. */
	untimed?: boolean;
}

export interface Scenario {
	/** Names the scenario and its variant, as the output file and every record carry it. */
	name: string;
	steps: Step[];
}

/** Holds one step of one run, as a line of the output file. */
export interface StepRecord {
	scenario: string;
	host: string;
	commit: string;
	dirty: boolean;
	cpu: number;
	run: number;
	step: string;
	ms: number | null;
	freezeMs: number | null;
	/** Holds the JS heap still in use after a forced garbage collection. */
	heapMb: number;
	/** Holds the heap V8 had taken from the system before that collection: near the step's peak. */
	heapReservedMb: number;
}

const root = join(import.meta.dirname, '..', '..');
const git = (...args: string[]) =>
	execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

/** Reads the heap in MB to one decimal: what V8 has reserved, then what survives a forced collection. */
async function heap(cdp: CDPSession) {
	const mb = (bytes: number) => Math.round(bytes / 1e5) / 10;
	const { totalSize } = await cdp.send('Runtime.getHeapUsage');
	await cdp.send('HeapProfiler.collectGarbage');
	const { usedSize } = await cdp.send('Runtime.getHeapUsage');
	return { heapMb: mb(usedSize), heapReservedMb: mb(totalSize) };
}

const longest = async (page: Page) =>
	Math.round(Math.max(0, ...(await longTasks(page, { reset: true }))));

/**
 * Runs `scenario` in the web app `runs` times at each CPU slowdown, each run in a fresh page, and
 * returns every step's record. Appends them to `out` as they come, so a crash keeps what was measured.
 */
export async function measureInWebApp(
	browser: Browser,
	scenario: Scenario,
	{ runs, cpu, out }: { runs: number; cpu: number[]; out: string }
): Promise<StepRecord[]> {
	const commit = git('rev-parse', '--short', 'HEAD');
	const dirty = git('status', '--porcelain', '--untracked-files=no') !== '';
	const records: StepRecord[] = [];
	for (const rate of cpu)
		for (let run = 1; run <= runs; run++) {
			const { page, cdp } = await openApp(browser);
			if (rate > 1) await throttleCpu(cdp, rate);
			await longest(page);
			for (const step of scenario.steps) {
				const t = Date.now();
				const own = await step.run({ page, cdp });
				await painted(page);
				const ms = own ? own.ms : Date.now() - t;
				const freezeMs = await longest(page);
				const record: StepRecord = {
					scenario: scenario.name,
					host: 'web',
					commit,
					dirty,
					cpu: rate,
					run,
					step: step.name,
					ms: step.untimed ? null : ms,
					freezeMs: step.untimed ? null : freezeMs,
					...(await heap(cdp))
				};
				records.push(record);
				appendFileSync(out, `${JSON.stringify(record)  }\n`);
				console.error(
					`  cpu ${rate}× run ${run}: ${step.name} ${record.ms ?? '-'} ms, ${record.heapMb} MB`
				);
			}
			await page.close();
		}
	return records;
}

/** Names the file a run of `scenario` writes, under `.scratch/claude/measure/`. */
export function outputFile(scenario: string, host: string) {
	const dir = join(root, '.scratch', 'claude', 'measure', scenario);
	mkdirSync(dir, { recursive: true });
	const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
	return join(
		dir,
		`${host}-${git('rev-parse', '--short', 'HEAD')}-${stamp}.ndjson`
	);
}

/** Formats the records as one table: a line per step and CPU slowdown, `median (min–max)` over runs. */
export function table(records: StepRecord[]): string {
	const groups = Map.groupBy(records, (r) => `${r.cpu}\u0000${r.step}`);
	const rows = [...groups.values()].map((rs) => {
		const of = (k: 'ms' | 'freezeMs' | 'heapMb' | 'heapReservedMb') =>
			rs[0][k] === null ? '-' : summary(rs.map((r) => r[k] as number));
		return [
			`${rs[0].cpu}×`,
			rs[0].step,
			of('ms'),
			of('freezeMs'),
			of('heapMb'),
			of('heapReservedMb')
		];
	});
	const head = [
		'cpu',
		'step',
		'ms',
		'longest freeze ms',
		'heap MB',
		'heap reserved MB'
	];
	const widths = head.map((h, i) =>
		Math.max(h.length, ...rows.map((r) => r[i].length))
	);
	return [head, ...rows]
		.map((r) =>
			r
				.map((c, i) => (i < 2 ? c.padEnd(widths[i]) : c.padStart(widths[i])))
				.join('  ')
		)
		.join('\n');
}
