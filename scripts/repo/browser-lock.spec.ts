import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	utimesSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
	describe as describeHolder,
	holderOf,
	lockDir,
	release,
	take
} from '../lib/browser-lock.ts';

const roots: string[] = [];
const freshLock = () => {
	const root = mkdtempSync(join(tmpdir(), 'browser-lock-'));
	roots.push(root);
	return join(root, 'lock');
};
afterEach(() => {
	for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

const me = {
	pid: process.pid,
	command: 'npx vitest run --project browser',
	cwd: '/repo',
	since: '2026-11-21T10:00:00.000Z'
};
/** Holds a pid no process has: past what Windows and Linux hand out. */
const GONE = 2 ** 30;

describe('the browser lock', () => {
	it('lives in the git directory the worktrees share', () => {
		expect(lockDir()).toMatch(/[\\/]\.git[\\/]arbitrary-ui-browser-lock$/);
	});

	it('is taken once; a second run finds it held and is told by whom', () => {
		const dir = freshLock();
		expect(take(dir, me)).toBe(true);
		expect(take(dir, { ...me, command: 'npm run test:vscode' })).toBe(false);
		expect(holderOf(dir)?.command).toBe(me.command);
		expect(describeHolder(dir, Date.parse('2026-11-21T10:07:00Z'))).toBe(
			`held by process ${process.pid} for 7 min: npx vitest run --project browser (in /repo)`
		);
	});

	it('is taken over from a holder that has died', () => {
		const dir = freshLock();
		expect(take(dir, { ...me, pid: GONE })).toBe(true);
		expect(take(dir, me)).toBe(true);
		expect(holderOf(dir)?.pid).toBe(process.pid);
	});

	it('left with no note, counts as dead only after 20 minutes', () => {
		const dir = freshLock();
		mkdirSync(dir);
		expect(take(dir, me)).toBe(false);
		const old = (Date.now() - 21 * 60_000) / 1000;
		utimesSync(dir, old, old);
		expect(take(dir, me)).toBe(true);
	});

	it('is freed only by its holder', () => {
		const dir = freshLock();
		take(dir, me);
		release(dir, GONE);
		expect(existsSync(dir)).toBe(true);
		release(dir, process.pid);
		expect(existsSync(dir)).toBe(false);
	});
});
