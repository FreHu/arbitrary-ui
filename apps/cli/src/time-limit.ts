// Stops a command that works on its data for too long. That work holds the main thread, where no timer
// fires meanwhile, so a worker thread holds the clock and ends the process. A command stops before it
// writes or not at all: endTimeLimit comes first in whatever writes.
import { basename } from 'node:path';
import { Worker } from 'node:worker_threads';

/** Holds how many seconds a command works when --time-limit doesn't say. */
export const DEFAULT_SECONDS = 60;

/** Stands in the clock while no time counts: stdin is being read, or the command writes. */
const PAUSED = 0;
/** Stands in the clock once the worker ends the process. */
const STOPPED = -1;

/**
 * Holds the worker's code. The clock is one number: a turn (1, 2, …) while time counts, which starts
 * afresh with each turn. Only one side can change a turn, to PAUSED or to STOPPED, so the process never
 * ends once the command has paused the clock to write.
 *
 * Windows ends a killed process with exit code 1. Elsewhere a killed one has the signal's code, the shell
 * says "Killed", and a container's first process takes no signal, so the main thread is made to exit, in
 * the middle of what it runs. Closing stderr first keeps Node's note about a debugger out of it.
 */
const TIMER = `
const { writeSync } = process.getBuiltinModule('node:fs');
const { clock, ms, line } = process.getBuiltinModule('node:worker_threads').workerData;
for (;;) {
	const turn = Atomics.load(clock, 0);
	if (turn === ${PAUSED}) Atomics.wait(clock, 0, turn);
	else if (
		Atomics.wait(clock, 0, turn, ms) === 'timed-out' &&
		Atomics.compareExchange(clock, 0, turn, ${STOPPED}) === turn
	) break;
}
try { writeSync(2, line + '\\n'); } catch {}
const kill = () => process.kill(process.pid, 'SIGKILL');
if (process.platform === 'win32') kill();
else {
	setTimeout(kill, 5000);
	const { Session } = process.getBuiltinModule('node:inspector');
	const session = new Session();
	session.connectToMainThread();
	session.post('Runtime.evaluate', {
		expression: "process.getBuiltinModule('node:fs').closeSync(2); process.reallyExit(1)"
	});
}
`;

let clock: Int32Array | undefined;
let turn = 0;

/** Reads --time-limit: a number of seconds, 0 for no limit. */
export function secondsArg(value: string | undefined): number {
	if (value === undefined) return DEFAULT_SECONDS;
	if (!/^\d+(\.\d+)?$/.test(value))
		throw new Error(
			`--time-limit: ${value}? A number of seconds, or 0 for no limit.`
		);
	return Number(value);
}

/** Says that a command stopped, on which files, and how to let it go on. */
export function stoppedLine(seconds: number, files: readonly string[]): string {
	const [first, ...more] = files.map((f) => basename(f));
	const on =
		first === undefined
			? ''
			: `, still working on ${first}${more.length ? ` and ${more.length} more` : ''}`;
	return `Stopped after ${seconds} second${seconds === 1 ? '' : 's'}${on}. --time-limit ${Math.ceil(seconds * 10)} gives it longer, --time-limit 0 sets no limit.`;
}

/** Ends the process with exit code 1 after `seconds` of work on `files`; 0 sets no limit. */
export function startTimeLimit(seconds: number, files: readonly string[]) {
	if (!seconds) return;
	clock = new Int32Array(new SharedArrayBuffer(4));
	resume();
	new Worker(TIMER, {
		eval: true,
		workerData: { clock, ms: seconds * 1000, line: stoppedLine(seconds, files) }
	}).unref();
}

function resume() {
	if (!clock) return;
	Atomics.store(clock, 0, ++turn);
	Atomics.notify(clock, 0);
}

/** Lifts the limit for the rest of the command, before its first write: a file is never left half written. */
export function endTimeLimit() {
	if (!clock) return;
	// Too late: the process is about to end, and nothing may be written meanwhile.
	if (Atomics.compareExchange(clock, 0, turn, PAUSED) === STOPPED)
		Atomics.wait(clock, 0, STOPPED);
}

/** Runs `read` with the clock stopped, and gives the command its whole time from there. */
export function untimed<T>(read: () => T): T {
	endTimeLimit();
	try {
		return read();
	} finally {
		resume();
	}
}
