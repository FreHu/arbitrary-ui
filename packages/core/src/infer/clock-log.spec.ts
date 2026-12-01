// Logs that start each line with a clock time and no date, as dev tools write them.
import { describe, expect, it } from 'vitest';
import { parseLog } from './formats/logs';
import { parseResponse } from './wire';

describe('a log of clock times', () => {
	it('reads Vite’s lines: the time, the source in brackets, the message', () => {
		const text = [
			'2:39:25 AM [vite-plugin-svelte] no Svelte config found at packages/core - using default configuration.',
			'2:39:26 AM [vite] page reload src/app.ts',
			'11:02:07 PM [vite] hmr update /src/App.svelte'
		].join('\n');
		const log = parseLog(text)!;
		expect(log.format).toBe('clock');
		expect(log.rows[0]).toEqual({
			time: '2:39:25 AM',
			source: 'vite-plugin-svelte',
			message:
				'no Svelte config found at packages/core - using default configuration.'
		});
		expect(log.rows[2].time).toBe('11:02:07 PM');
	});

	it('reads Gulp’s bracketed times, a stack trace kept with its entry', () => {
		const text = [
			'[14:02:11] Using gulpfile ~/site/gulpfile.js',
			"[14:02:11] Starting 'build'...",
			'[14:02:13] Error: Cannot find module',
			'    at Module._resolveFilename (node:internal/modules:1)'
		].join('\n');
		const rows = parseResponse(text, 'build.txt').value as Record<
			string,
			unknown
		>[];
		expect(rows).toHaveLength(3);
		expect(rows[0]).toEqual({
			time: '14:02:11',
			message: 'Using gulpfile ~/site/gulpfile.js'
		});
		expect(rows[2].message).toContain('at Module._resolveFilename');
	});

	it('takes no note with times of minutes alone for a log', () => {
		expect(
			parseLog('10:00 standup\n11:30 review\n12:00 lunch')
		).toBeUndefined();
	});
});
