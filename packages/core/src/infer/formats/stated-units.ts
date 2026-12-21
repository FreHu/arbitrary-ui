// Reads the units a format's specification states for its fields, so its numbers show in them: a
// trace's `ts` counts microseconds, not epoch seconds.
import { isPlainObject } from '../guards';
import type { AuiOptions, FieldOptions } from '../aui';

/** Holds how many items of a list are read to tell what it holds. */
const SAMPLE = 20;

const MICROS: FieldOptions = { sourceUnit: 'us' };

/**
 * Decides whether a list holds Trace Event Format events: objects with a one- or two-letter phase
 * (`ph`), and a number at `ts` in at least one.
 * https://docs.google.com/document/d/1CvAClvFfyA5R-PhYUmn5OOQtYMH4h6I0nSsKchNAySU
 */
function isTraceEvents(v: unknown): v is Record<string, unknown>[] {
	if (!Array.isArray(v) || v.length === 0) return false;
	const sample = v.slice(0, SAMPLE);
	return (
		sample.every(
			(e) =>
				isPlainObject(e)
				&& typeof e.ph === 'string'
				&& /^[A-Za-z()]{1,2}$/.test(e.ph)
		)
		&& sample.some((e) => typeof (e as Record<string, unknown>).ts === 'number')
	);
}

/** Lists the trace event fields the format counts in microseconds: when, how long, and both in thread time. */
const TRACE_MICROS = ['ts', 'dur', 'tts', 'tdur'];

/** Gives each of a trace's events' microsecond fields its unit, the events under `at`. */
const traceOptions = (at: string): AuiOptions =>
	Object.fromEntries(TRACE_MICROS.map((k) => [`${at}[*].${k}`, MICROS]));

/**
 * Decides whether a value is a CPU profile as V8 and Chrome's DevTools write it (`.cpuprofile`): its
 * `startTime` and `endTime` count microseconds from a monotonic origin, as do its `timeDeltas`.
 */
const isCpuProfile = (v: Record<string, unknown>) =>
	Array.isArray(v.nodes)
	&& Array.isArray(v.samples)
	&& Array.isArray(v.timeDeltas)
	&& typeof v.startTime === 'number';

/**
 * Returns the options a document's format states for its fields: the Trace Event Format (Chrome,
 * Perfetto) and a V8 CPU profile count time in microseconds. Its numbers under a moment word then
 * read in that unit, as a date only when they are one. Empty for any other value.
 */
export function statedUnits(value: unknown): AuiOptions {
	if (isTraceEvents(value)) return traceOptions('$');
	if (!isPlainObject(value)) return {};
	if (isTraceEvents(value.traceEvents)) return traceOptions('$.traceEvents');
	if (isCpuProfile(value))
		return {
			'$.startTime': MICROS,
			'$.endTime': MICROS,
			'$.timeDeltas[*]': MICROS
		};
	return {};
}
