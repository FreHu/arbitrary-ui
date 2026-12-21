import { describe, expect, it } from 'vitest';
import { EACH, resolveOptions } from '../aui';
import { EN_UTC } from '../infer-testing';
import { formatValue } from '../values';
import { parseResponse } from '../wire';
import { statedUnits } from './stated-units';

/** Shows the event field `key` of a parsed document at `path`, with the options its format states. */
function shown(text: string, path: (string | typeof EACH)[], value: number) {
	const { comments } = parseResponse(text, 'trace.json');
	const key = path.at(-1) as string;
	return formatValue(
		key,
		value,
		undefined,
		EN_UTC,
		resolveOptions(comments, path)
	).text;
}

// A Chrome DevTools Performance export, as the Trace Event Format's JSON Object Format writes it:
// `ts` counts microseconds from a monotonic origin, not the epoch.
const trace = JSON.stringify({
	traceEvents: [
		{ name: 'thread_name', ph: 'M', pid: 1, tid: 2, args: { name: 'Main' } },
		{ name: 'RunTask', ph: 'X', ts: 3419174238, dur: 1420, pid: 1, tid: 2 },
		{ name: 'Layout', ph: 'B', ts: 3419175000, pid: 1, tid: 2 }
	],
	displayTimeUnit: 'ms'
});

describe('statedUnits', () => {
	it('reads a trace’s ts as microseconds since its start, not a date in 2078', () => {
		expect(shown(trace, ['traceEvents', EACH, 'ts'], 3419174238)).toBe(
			'57 min'
		);
		expect(shown(trace, ['traceEvents', EACH, 'dur'], 1420)).toBe('1 ms');
	});

	it('reads the JSON Array Format too', () => {
		const events = JSON.stringify([
			{ name: 'a', ph: 'X', ts: 1500, dur: 250, pid: 1, tid: 1 },
			{ name: 'b', ph: 'i', ts: 2000, pid: 1, tid: 1, s: 't' }
		]);
		expect(shown(events, [EACH, 'dur'], 250)).toBe('250 µs');
	});

	it('shows a trace written with epoch microseconds as dates', () => {
		expect(
			shown(trace, ['traceEvents', EACH, 'ts'], 1_700_000_000_000_000)
		).toBe('Nov 14, 2023, 10:13 PM');
	});

	it('reads a V8 CPU profile’s start and end in microseconds', () => {
		const profile = {
			nodes: [{ id: 1, callFrame: { functionName: '(root)' } }],
			startTime: 361775547227,
			endTime: 361776547227,
			samples: [1],
			timeDeltas: [125]
		};
		expect(statedUnits(profile)['$.startTime']).toEqual({ sourceUnit: 'us' });
		expect(shown(JSON.stringify(profile), ['startTime'], 361775547227)).toBe(
			'4.2 d'
		);
	});

	it.each([
		[
			'a list of objects with a ph field that isn’t a phase',
			[{ ph: 7.2, ts: 1 }]
		],
		['events without a ts', [{ ph: 'M', name: 'x' }]],
		['an object with no traceEvents', { events: [{ ph: 'X', ts: 1 }] }],
		['a list of numbers', [1, 2, 3]]
	])('states nothing for %s', (_, value) => {
		expect(statedUnits(value)).toEqual({});
	});
});

describe('a stated unit under a moment word', () => {
	const f = (value: number, sourceUnit?: string) =>
		formatValue(
			'ts',
			value,
			undefined,
			EN_UTC,
			sourceUnit ? { sourceUnit: sourceUnit as never } : undefined
		).text;

	it('still reads epoch seconds as a date when nothing is stated', () => {
		expect(f(1700000000)).toBe('Nov 14, 2023, 10:13 PM');
	});

	it('reads the number in the stated unit', () => {
		expect(f(1700000000, 'ms')).toBe('19.7 d');
		expect(f(1700000000000, 'ms')).toBe('Nov 14, 2023, 10:13 PM');
	});

	it('shows a number stated as another kind of unit as no date', () => {
		expect(f(1700000000, 'percent')).not.toMatch(/2023/);
	});
});
