import { describe, expect, it } from 'vitest';
import { parseLog } from './formats/logs';
import { lineCounter, lineFinder, lineNumberAt, linesOf } from './lines';
import { parseResponse } from './wire';

/** Holds every kind of line break, two of them in a row, and one at the end. */
const MIXED = 'one\r\ntwo\rthree\n\r\rsix\r\r\neight\n';

describe('lines', () => {
	it('splits at `\\r\\n`, `\\n` and a `\\r` alone, each line at its place', () => {
		const lines = linesOf(MIXED);
		expect(lines.map((l) => l.text)).toEqual([
			'one',
			'two',
			'three',
			'',
			'',
			'six',
			'',
			'eight',
			''
		]);
		for (const l of lines) expect(MIXED.slice(l.start, l.end)).toBe(l.text);
	});

	it('numbers a place the same however it is asked', () => {
		const finder = lineFinder(MIXED);
		const counter = lineCounter(MIXED);
		for (const [i, { start, end }] of linesOf(MIXED).entries())
			for (let at = start; at <= end; at++) {
				counter.count(at);
				expect([counter.line, finder(at), lineNumberAt(MIXED, at)]).toEqual([
					i + 1,
					i + 1,
					i + 1
				]);
			}
	});
});

describe('a log with a progress bar in it', () => {
	const bar = Array.from({ length: 50 }, (_, i) => `${2 * i}%`).join('\r');
	it.each([
		['plain', '2026-10-27 10:00:00 INFO start', '2026-10-27 10:00:09 INFO end'],
		['clock', '10:00:00 [build] start', '10:00:09 [build] end'],
		[
			'syslog',
			'Oct 27 10:00:00 web1 app: start',
			'Oct 27 10:00:09 web1 app: end'
		],
		['logfmt', 'level=info msg=start', 'level=info msg=end'],
		['json', '{"msg":"start"}', '{"msg":"end"}'],
		[
			'access',
			'1.2.3.4 - - [27/Oct/2026:10:00:00 +0000] "GET /a HTTP/1.1" 200 5',
			'1.2.3.4 - - [27/Oct/2026:10:00:09 +0000] "GET /b HTTP/1.1" 200 5'
		]
	])('%s: loses nothing, before and after it', (format, first, last) => {
		// Fewer entries than the bar redraws: it counts once in telling that this is a log.
		const head = Array<string>(3).fill(first).join('\n');
		const text = `${head}\n${bar}\rdone\n${last}\n`;
		const log = parseLog(text)!;
		expect(log.format).toBe(format);
		// Nothing ahead of parseLog takes the file, whatever it is called.
		for (const name of ['app.log', 'build.txt', undefined])
			expect(parseResponse(text, name).log).toBe(format);
		expect(log.rows.at(-1)).toEqual(parseLog(`${head}\n${last}`)!.rows.at(-1));
		// An entry that runs on holds the bar's breaks as written; the ranges leave out nothing but the breaks between.
		const shown = log.ranges.map((r) => text.slice(r.start, r.end)).join('\n');
		const breaks = (s: string) => s.replaceAll('\r', '\n');
		expect(breaks(shown)).toBe(breaks(text.trimEnd()));
	});
});
