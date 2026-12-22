import { describe, expect, it } from 'vitest';
import type { WorkspaceFiles } from './types';
import { watchFile } from './watch';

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
