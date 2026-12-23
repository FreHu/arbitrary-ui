import { describe, expect, it } from 'vitest';
import type { WorkspaceFiles } from './types';
import { watchBeside, watchFile } from './watch';

describe('watching a file for changes outside this tab', () => {
	it('reloads on another version, and ignores this tab’s own echo and absence', async () => {
		const frames = [
			{ kind: 'ready' as const },
			{
				kind: 'change' as const,
				change: { absolutePath: 'a.csv', version: 'v1' }
			},
			{
				kind: 'change' as const,
				change: { absolutePath: 'a.csv', version: 'v2' }
			},
			{
				kind: 'change' as const,
				change: { absolutePath: 'a.csv', absent: true as const }
			},
			{
				kind: 'change' as const,
				change: { absolutePath: 'a.csv', version: 'v2' }
			}
		];
		let known = 'v1';
		const remote = {
			async *changes() {
				for (const frame of frames) yield frame;
			}
		} as unknown as WorkspaceFiles;
		let reloads = 0;
		await watchFile(
			remote,
			's',
			'a.csv',
			new AbortController().signal,
			() => known,
			() => {
				reloads += 1;
				known = 'v2';
			}
		);
		expect(reloads).toBe(1);
	});
});

describe('watching the files beside it', () => {
	it('says each write, new file and deletion once, however often the Host repeats it', async () => {
		const version = (v: string) => ({
			kind: 'change' as const,
			change: { absolutePath: 'a.css', version: v }
		});
		const absent = {
			kind: 'change' as const,
			change: { absolutePath: 'a.css', absent: true as const }
		};
		const frames = [
			{ kind: 'ready' as const },
			absent,
			absent,
			version('v1'),
			// The Host reports a read as well.
			version('v1'),
			version('v2'),
			absent
		];
		const remote = {
			async *changes(_session: string, path: string) {
				if (path === 'unwatchable') throw new Error('watch-unsupported');
				yield* frames;
			}
		} as unknown as WorkspaceFiles;
		let said = 0;
		await watchBeside(
			remote,
			's',
			['unwatchable', 'a.css'],
			new AbortController().signal,
			() => (said += 1)
		);
		expect(said).toBe(4);
	});
});
