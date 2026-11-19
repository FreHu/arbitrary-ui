// Reports, as a node:test reporter, how long each UI test and the whole run took, printed at the end and
// appended to .vscode-test/ui-test-timings.jsonl (one line per run), so the next change to the
// tests can be measured against the last runs.
import { appendFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';

interface Timed {
	file: string;
	name: string;
	ms: number;
	outcome: 'pass' | 'fail' | 'skip';
}

interface TestEvent {
	type: string;
	data: {
		name: string;
		nesting: number;
		file?: string;
		skip?: unknown;
		todo?: unknown;
		details?: { duration_ms?: number; type?: string };
	};
}

const HISTORY = join(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'.vscode-test',
	'ui-test-timings.jsonl'
);

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export default async function* timings(source: AsyncIterable<TestEvent>) {
	const started = Date.now();
	const timed: Timed[] = [];
	// Holds each `describe` sharing one VS Code (`session` in harness.ts): its time holds the start-up and
	// the resets between its tests, which theirs leave out.
	const sessions: Timed[] = [];
	for await (const { type, data } of source) {
		if (type !== 'test:pass' && type !== 'test:fail') continue;
		// A file whose tests a name pattern left out is reported as a test named after the file.
		if (data.file && basename(data.name) === basename(data.file)) continue;
		const suite = data.details?.type === 'suite';
		if (suite ? data.nesting !== 0 : data.nesting > 1) continue;
		let outcome: Timed['outcome'] = type === 'test:pass' ? 'pass' : 'fail';
		if (data.skip || data.todo) outcome = 'skip';
		(suite ? sessions : timed).push({
			file: basename(data.file ?? ''),
			name: data.name,
			ms: data.details?.duration_ms ?? 0,
			outcome
		});
	}
	const total = Date.now() - started;
	const ran = timed
		.filter((t) => t.outcome !== 'skip')
		.sort((a, b) => b.ms - a.ms);
	const width = Math.max(...ran.map((t) => `${t.file} › ${t.name}`.length), 0);
	yield '\nUI test timings, slowest first:\n';
	for (const t of ran)
		yield `${seconds(t.ms).padStart(8)}  ${`${t.file} › ${t.name}`.padEnd(width)}${t.outcome === 'fail' ? '  FAILED' : ''}\n`;
	if (sessions.length) {
		yield 'Shared sessions, start-up and resets included:\n';
		for (const s of [...sessions].sort((a, b) => b.ms - a.ms))
			yield `${seconds(s.ms).padStart(8)}  ${s.file} › ${s.name}${s.outcome === 'fail' ? '  FAILED' : ''}\n`;
	}
	yield `${seconds(total).padStart(8)}  the whole run (${ran.length} ${ran.length === 1 ? 'test' : 'tests'})\n`;
	mkdirSync(join(HISTORY, '..'), { recursive: true });
	const run = {
		at: new Date(started).toISOString(),
		totalMs: total,
		tests: timed,
		sessions
	};
	appendFileSync(HISTORY, `${JSON.stringify(run)}\n`);
	yield `Appended to ${HISTORY}\n`;
}
