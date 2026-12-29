import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TempFolder } from './files-testing';
import { secondsArg, stoppedLine } from './time-limit';

const MODULE = pathToFileURL(join(import.meta.dirname, 'time-limit.ts')).href;
const folder = new TempFolder();

/** Runs `code` in a Node of its own, with the module's functions at hand, and closes its stdin after `ms`. */
function run(code: string, stdinMs = 0) {
	const { promise, resolve } = Promise.withResolvers<{
		code: number | null;
		out: string;
		err: string;
	}>();
	const child = spawn(
		process.execPath,
		[
			'--input-type=module',
			'-e',
			`import { startTimeLimit, endTimeLimit, untimed } from ${JSON.stringify(MODULE)};
			import { readFileSync, writeFileSync } from 'node:fs';
			const busy = (ms) => { const end = Date.now() + ms; while (Date.now() < end); };
			${code}`
		],
		{ cwd: folder.dir }
	);
	let [out, err] = ['', ''];
	child.stdout.on('data', (d) => (out += String(d)));
	child.stderr.on('data', (d) => (err += String(d)));
	child.on('close', (exit) => resolve({ code: exit, out, err }));
	setTimeout(() => child.stdin.end('piped'), stdinMs);
	return promise;
}

describe('the time limit', () => {
	it('stops a pattern that backtracks forever: one line on stderr, exit code 1', async () => {
		expect(
			await run(
				`startTimeLimit(0.3, ['/data/orders.json']); /(a+)+b/.test('a'.repeat(60));`
			)
		).toEqual({
			code: 1,
			out: '',
			err: `${stoppedLine(0.3, ['orders.json'])}\n`
		});
	});

	it('stops a command that waits for something', async () => {
		const ended = await run(
			`startTimeLimit(0.3, []); setTimeout(() => console.log('went on'), 20_000);`
		);
		expect(ended).toMatchObject({ code: 1, out: '' });
	});

	it('leaves a command that ends in time alone, and doesn’t keep it open', async () => {
		expect(
			await run(`startTimeLimit(30, ['a.json']); console.log('done');`)
		).toEqual({ code: 0, out: 'done\n', err: '' });
	});

	it('sets none at 0', async () => {
		expect(
			await run(`startTimeLimit(0, []); busy(500); console.log('done');`)
		).toMatchObject({ code: 0, out: 'done\n' });
	});

	it('doesn’t stop what has begun to write', async () => {
		const ended = await run(
			`startTimeLimit(0.5, []); endTimeLimit(); busy(1200); writeFileSync('out.txt', 'whole');`
		);
		expect(ended).toMatchObject({ code: 0, err: '' });
		expect(readFileSync(join(folder.dir, 'out.txt'), 'utf8')).toBe('whole');
	});

	it('writes nothing once it has stopped', async () => {
		const ended = await run(
			`startTimeLimit(0.3, []);
			const end = Date.now() + 20_000;
			for (let i = 0; Date.now() < end; i++) await i;
			endTimeLimit(); writeFileSync('out.txt', 'late');`
		);
		expect(ended.code).toBe(1);
		expect(existsSync(join(folder.dir, 'out.txt'))).toBe(false);
	});

	it('doesn’t count the wait for stdin, and counts the work after it', async () => {
		const read = `startTimeLimit(0.6, ['stdin']); console.log(untimed(() => readFileSync(0, 'utf8')));`;
		const [ended, stopped] = await Promise.all([
			run(read, 1500),
			run(`${read} busy(20_000);`, 1500)
		]);
		expect(ended).toEqual({ code: 0, out: 'piped\n', err: '' });
		expect(stopped).toMatchObject({ code: 1, out: 'piped\n' });
	});
});

describe('secondsArg', () => {
	it('reads seconds, 60 unless given', () => {
		expect(
			[undefined, '600', '0', '1.5'].map((value) => secondsArg(value))
		).toEqual([60, 600, 0, 1.5]);
	});

	it.each(['-5', 'abc', '', '60s', 'Infinity', '1e3'])('refuses %j', (value) =>
		expect(() => secondsArg(value)).toThrow(`--time-limit: ${value}? A number`)
	);
});

describe('stoppedLine', () => {
	it('names the file, or how many, and both uses of the option', () => {
		expect(stoppedLine(60, ['data/orders.json'])).toBe(
			'Stopped after 60 seconds, still working on orders.json. --time-limit 600 gives it longer, --time-limit 0 sets no limit.'
		);
		expect(stoppedLine(1, ['a.yml', 'b.yml', 'c.yml'])).toMatch(
			/^Stopped after 1 second, still working on a\.yml and 2 more\. /
		);
		expect(stoppedLine(60, [])).toMatch(/^Stopped after 60 seconds\. /);
	});
});
