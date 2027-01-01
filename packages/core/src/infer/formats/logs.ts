/**
 * Reads log files as rows: one entry per line in the formats logs are written in, or several lines for
 * an entry that runs on (a stack trace under its error). Detection looks at the first lines; a
 * line the format doesn't fit still shows, as a message, rather than failing the file.
 *
 * - JSON lines: pino, bunyan, zap, Serilog, Docker, ECS. Numeric pino levels stay numbers, shown by
 *   their names through the options the log states (pinoLevelOptions), and so do Serilog's fields (clef.ts).
 * - logfmt: `time=… level=info msg="request done" status=200` (Heroku, Go).
 * - Common and Combined Log Format: Apache and Nginx access logs.
 * - syslog: RFC 3164 (`Oct 27 10:00:00 web1 sshd[42]: …`) and RFC 5424 (`<34>1 2026-…`), whose details in
 *   brackets are fields too.
 * - Plain lines: `2026-10-27 10:00:00,123 ERROR [main] c.e.App - message`, Java, Python, .NET.
 * - A clock time, a source in brackets, a message, as dev tools write them: `2:39:25 AM [vite] …`
 *   (Vite), `[14:02:11] Starting 'build'…` (Gulp).
 */
import { readerKindOf } from '../file-names';
import { linesOf, type Line } from '../lines';
import { setOwn } from '../record';
import { isPlainObject, NUMBER, twoDigits } from '../guards';
import { jsonString, parseJsonStringFresh } from '../json';
import { clefOptions } from './clef';
import { EACH, pathPattern, type AuiOptions } from '../aui';

export type LogFormat =
	| 'json'
	| 'logfmt'
	| 'access'
	| 'syslog'
	| 'plain'
	| 'clock';

/** Says where a record stops partway: its row, and its line in the file. */
export interface CutLine {
	row: number;
	line: number;
}

export interface ParsedLog {
	format: LogFormat;
	rows: Record<string, unknown>[];
	/** Lists the lines of a JSON-lines log that open an object and don't read: each shows as its text. */
	cut?: CutLine[];
	/** Holds where each row's lines sit in the text, for jumping between the two. */
	ranges: { start: number; end: number }[];
	/** Holds the options the log states about how its fields show (jsonLogOptions); empty for none. */
	options: AuiOptions;
}

type LineReader = (line: string) => Record<string, unknown> | undefined;

/** Below this share of the first lines, a format is a coincidence, not the file's. */
const SHARE = 0.6;
const SAMPLE = 50;

/**
 * Gives the first lines that tell a log's format, each as what stands on it. A line here ends at `\n`, so that a
 * progress bar, which redraws itself with a `\r` alone, counts once however often it does; with `redraws`, each
 * redraw is a line too.
 */
function sampleOf(
	text: string,
	lines: readonly Line[],
	redraws: boolean
): string[][] {
	const sample: string[][] = [];
	let parts: string[] = [];
	for (const l of lines) {
		if (l.text.trim()) parts.push(l.text);
		if (!redraws && text[l.end] === '\r' && text[l.end + 1] !== '\n') continue;
		if (parts.length && sample.push(parts) === SAMPLE) break;
		parts = [];
	}
	return sample;
}

/** Tells the format the lines of a sample are written in; undefined for none. */
function formatOf(sample: string[][]): LogFormat | undefined {
	if (sample.length < 2) return undefined;
	return (Object.keys(READERS) as LogFormat[]).find((f) => {
		const fits = (parts: string[]) => parts.some((p) => READERS[f](p));
		const matched = sample.filter(fits).length;
		// A stack trace's lines don't count against a format whose entries run on: it starts the
		// file and repeats.
		return RUNS_ON.has(f)
			? fits(sample[0]) && matched >= 2
			: matched >= sample.length * SHARE;
	});
}

export function parseLog(text: string): ParsedLog | undefined {
	const lines = linesOf(text);
	// A progress bar counts once, so as not to outvote the entries. Where no format fits then, the
	// redraws may be the entries, as of a script that prints each step over the last.
	const format =
		formatOf(sampleOf(text, lines, false))
		?? formatOf(sampleOf(text, lines, true));
	if (!format) return undefined;
	const read = READERS[format];
	const rows: Record<string, unknown>[] = [];
	const ranges: ParsedLog['ranges'] = [];
	const cut: CutLine[] = [];
	for (const [i, l] of lines.entries()) {
		if (!l.text.trim()) continue;
		const entry = read(l.text);
		if (entry) {
			rows.push(entry);
			ranges.push({ start: l.start, end: l.end });
			continue;
		}
		// Indented, or a line plain and syslog entries run on into: part of the entry above.
		const prev = rows.at(-1);
		if (prev && RUNS_ON.has(format) && typeof prev.message === 'string') {
			prev.message += `\n${l.text}`;
			ranges[ranges.length - 1].end = l.end;
			continue;
		}
		if (format === 'json' && l.text.trimStart().startsWith('{'))
			cut.push({ row: rows.length, line: i + 1 });
		rows.push({ message: l.text });
		ranges.push({ start: l.start, end: l.end });
	}
	if (format === 'syslog') nameDetails(rows);
	return {
		format,
		rows,
		ranges,
		...(cut.length && { cut }),
		options: format === 'json' ? jsonLogOptions(rows) : {}
	};
}

/** States how a JSON-lines log shows, by the logger that wrote it: pino's level names, CLEF's fields. */
export const jsonLogOptions = (
	rows: Record<string, unknown>[]
): AuiOptions => ({ ...pinoLevelOptions(rows), ...clefOptions(rows) });

/** Lists the formats whose entries run on over lines that don't start a new one. */
const RUNS_ON = new Set<LogFormat>(['plain', 'clock', 'syslog']);

/**
 * Gives the text of each record of a log as it was read, blank lines left out. `framed`: wire.ts read it as a JSON
 * value a line, where a record ends at `\n`, as JSON Lines says, and a `\r` alone is JSON's own space. Else parseLog
 * read it, by lines of any kind.
 */
export const logRecords = (text: string, framed?: boolean): string[] =>
	(framed ? text.split('\n') : linesOf(text).map((l) => l.text)).filter((l) =>
		l.trim()
	);

const json: LineReader = (line) => {
	const v = parseJsonStringFresh(line);
	return isPlainObject(v) ? v : undefined;
};

/**
 * Reads a quoted logfmt value: JSON's escapes where JSON reads it whole, else the text as written with
 * only `\"` and `\\` undone, so `"C:\data\x.csv"` keeps its backslashes.
 */
const quoted = (raw: string) =>
	jsonString(raw) ?? raw.slice(1, -1).replace(/\\(["\\])/g, '$1');

/** Matches `key=value`, `key="quoted \" value"`, or a bare `key`, between spaces. */
const LOGFMT_PAIR = /([^\s=]+)(?:=("(?:[^"\\]|\\.)*"|\S*))?/g;
const logfmt: LineReader = (line) => {
	const out: Record<string, unknown> = {};
	let pairs = 0;
	for (const m of line.matchAll(LOGFMT_PAIR)) {
		const [, key, raw] = m;
		if (raw === undefined) {
			setOwn(out, key, true);
			continue;
		}
		pairs++;
		setOwn(out, key, raw.startsWith('"') ? quoted(raw) : scalar(raw));
	}
	// Two pairs at least: one `a=b` in a sentence isn't a log line.
	return pairs >= 2 && pairs * 2 >= Object.keys(out).length ? out : undefined;
};

/** Tells whether a logfmt line writes a key twice: it reads as its last value alone. */
export function repeatsLogfmtKey(line: string): boolean {
	const keys = [...line.matchAll(LOGFMT_PAIR)].map(([, key]) => key);
	return new Set(keys).size < keys.length;
}

/** Turns a plain number or boolean into one; the rest stays text (IDs with leading zeros too). */
function scalar(s: string): unknown {
	if (NUMBER.test(s)) return Number(s);
	if (s === 'true' || s === 'false') return s === 'true';
	return s;
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** Turns `27/Oct/2026:10:00:00 +0000` into ISO 8601. */
function accessTime(s: string): string {
	const m =
		/^(\d{2})\/(\w{3})\/(\d{4}):(\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/.exec(
			s
		);
	if (!m) return s;
	const month = twoDigits(MONTHS.indexOf(m[2]) + 1);
	return `${m[3]}-${month}-${m[1]}T${m[4]}${m[5]}:${m[6]}`;
}

const ACCESS =
	/^(\S+) (\S+) (\S+) \[([^\]]+)\] "([^"]*)" (\d{3}) (\d+|-)(?: "([^"]*)" "([^"]*)")?/;
const access: LineReader = (line) => {
	const m = ACCESS.exec(line);
	if (!m) return undefined;
	const [method, path, protocol] = m[5].split(' ');
	const out: Record<string, unknown> = {
		time: accessTime(m[4]),
		client: m[1],
		ident: m[2],
		user: m[3],
		method,
		path,
		protocol,
		status: Number(m[6]),
		bytes: m[7] === '-' ? 0 : Number(m[7]),
		referrer: m[8],
		userAgent: m[9]
	};
	// `-` is the format's word for nothing.
	for (const [k, v] of Object.entries(out))
		if (v === '-' || v === undefined) delete out[k];
	return out;
};

/** Names syslog severities by number, as the priority's lowest three bits give them. */
const SEVERITIES = [
	'emergency',
	'alert',
	'critical',
	'error',
	'warning',
	'notice',
	'info',
	'debug'
];
const RFC5424 = /^<(\d{1,3})>1 (\S+) (\S+) (\S+) (\S+) (\S+)(?: (.*))?$/;

/** Holds a detail of a syslog line: `email="ann@example.com"` of the group `user`; without a name, a group that has none. */
interface Detail {
	group: string;
	name?: string;
	value?: string;
}
/** Marks a syslog row's details until every line is read, as what one is called depends on them all (nameDetails). */
const DETAILS = Symbol('details');
type SyslogRow = Record<string, unknown> & { [DETAILS]?: Detail[] };

/** Matches a group of details, RFC 5424's structured data: `[user@32473 email="ann@example.com"]`, the number whose it is. */
const GROUP = /\[([^\s=\]"]+)((?: +[^\s=\]"]+="(?:[^"\\\]]|\\.)*")*) *\]/y;
const PARAM = /([^\s=\]"]+)="((?:[^"\\\]]|\\.)*)"/g;

/** Splits what follows a line's header into its details and its message; what is no details stays in the message. */
function detailsOf(rest: string): { details: Detail[]; message: string } {
	if (rest === '-' || rest.startsWith('- '))
		return { details: [], message: rest.slice(2) };
	const details: Detail[] = [];
	let at = 0;
	for (;;) {
		GROUP.lastIndex = at;
		const m = GROUP.exec(rest);
		if (!m) break;
		at = GROUP.lastIndex;
		const group = m[1].replace(/@[\d.]+$/, '');
		const params = [...m[2].matchAll(PARAM)];
		if (!params.length) details.push({ group });
		for (const [, name, value] of params)
			details.push({ group, name, value: value.replace(/\\(["\\\]])/g, '$1') });
	}
	const whole = at > 0 && (at === rest.length || rest[at] === ' ');
	// A bracket alone may be the message's own: `[main] started`.
	return whole && details.some((d) => d.name !== undefined)
		? { details, message: rest.slice(at + 1) }
		: { details: [], message: rest };
}

/**
 * Puts each row's details in it as fields, named alike on every line: by their own name, with the group before it
 * (`user.id`) where a field of the line has that name or two groups do. One repeated in its group is a list.
 */
function nameDetails(rows: SyslogRow[]) {
	const groups = new Map<string, Set<string>>();
	const taken = new Set(rows.flatMap((r) => Object.keys(r)));
	for (const { group, name } of rows.flatMap((r) => r[DETAILS] ?? []))
		if (name !== undefined)
			groups.set(name, (groups.get(name) ?? new Set()).add(group));
	for (const row of rows) {
		const details = row[DETAILS];
		delete row[DETAILS];
		const found = new Map<string, (string | true)[]>();
		for (const { group, name, value } of details ?? []) {
			const plain = name !== undefined && !taken.has(name);
			const alone = plain && groups.get(name)!.size === 1;
			const key =
				alone || name === undefined ? (name ?? group) : `${group}.${name}`;
			found.set(key, [...(found.get(key) ?? []), value ?? true]);
		}
		for (const [key, values] of found)
			if (!Object.hasOwn(row, key))
				setOwn(row, key, values.length > 1 ? values : values[0]);
	}
}
const RFC3164 =
	/^(?:<(\d{1,3})>)?([A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d) (\S+) ([^\s:[]+)(?:\[(\d+)\])?: ?(.*)$/;
const syslog: LineReader = (line) => {
	let m = RFC5424.exec(line);
	if (m) {
		const { details, message } = detailsOf(m[7] ?? '');
		const out: SyslogRow = {
			time: m[2],
			level: SEVERITIES[Number(m[1]) % 8],
			host: m[3],
			app: m[4],
			pid: m[5],
			msgId: m[6],
			message
		};
		for (const [k, v] of Object.entries(out)) if (v === '-') delete out[k];
		if (details.length) out[DETAILS] = details;
		return out;
	}
	m = RFC3164.exec(line);
	if (!m) return undefined;
	return {
		time: m[2],
		...(m[1] !== undefined && { level: SEVERITIES[Number(m[1]) % 8] }),
		host: m[3],
		app: m[4],
		...(m[5] !== undefined && { pid: Number(m[5]) }),
		message: m[6]
	};
};

const LEVELS =
	'TRACE|DEBUG|FINE|INFO|INFORMATION|NOTICE|WARN|WARNING|ERROR|ERR|SEVERE|FATAL|CRITICAL|CRIT';
const PLAIN = new RegExp(
	`^(\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?)\\s*(?:[|-]\\s*)?\\[?(${LEVELS})\\]?\\s*(?:[|:-]\\s*)?(.*)$`,
	'i'
);
const plain: LineReader = (line) => {
	const m = PLAIN.exec(line);
	if (!m) return undefined;
	let rest = m[3];
	const out: Record<string, unknown> = {
		time: m[1].replace(' ', 'T').replace(',', '.'),
		level: m[2].toLowerCase()
	};
	// `[main]`: the thread; `c.e.App - `: the logger, as Logback and log4j write them.
	const thread = /^\[([^\]]+)\]\s+/.exec(rest);
	if (thread) {
		out.thread = thread[1];
		rest = rest.slice(thread[0].length);
	}
	const logger = /^([\w.$]+)\s+-\s+/.exec(rest);
	if (logger) {
		out.logger = logger[1];
		rest = rest.slice(logger[0].length);
	}
	out.message = rest;
	return out;
};

/**
 * Matches a line that starts with a clock time and no date, 24-hour or with AM/PM, bracketed or not,
 * then a source in brackets or not, then the message. Seconds are required: `10:00 meeting` is a note.
 */
const CLOCK =
	/^\[?(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,9})?(?:\s?[AaPp]\.?[Mm]\.?)?)\]?\s+(?:\[([^\]]+)\]\s+)?(\S.*)$/;
const clock: LineReader = (line) => {
	const m = CLOCK.exec(line);
	if (!m) return undefined;
	return {
		time: m[1],
		...(m[2] !== undefined && { source: m[2] }),
		message: m[3]
	};
};

/** Holds the line readers, tried in this order: the stricter shapes first, so a looser one doesn't claim their lines. */
const READERS: Record<LogFormat, LineReader> = {
	json,
	access,
	syslog,
	plain,
	clock,
	logfmt
};

/** pino and bunyan write levels as numbers: 30 is info, 50 error. */
const PINO: Record<number, string> = {
	10: 'trace',
	20: 'debug',
	30: 'info',
	40: 'warn',
	50: 'error',
	60: 'fatal'
};
/**
 * States how pino's and bunyan's numeric levels show, when every level is one of theirs: as chips
 * named as the loggers name them, so 50 reads `error` and takes its tone. The numbers stay as
 * written, for a schema, a filter or `select` to match. `rows` sit at the top of the document.
 */
export function pinoLevelOptions(rows: Record<string, unknown>[]): AuiOptions {
	const levels = rows.map((r) => r.level).filter((l) => l !== undefined);
	if (!levels.length || !levels.every((l) => typeof l === 'number' && PINO[l]))
		return {};
	return {
		[pathPattern([EACH, 'level'])]: { format: 'chip', values: { ...PINO } }
	};
}

/** Tells whether a name says a log: `.log`, or JSON lines (`.jsonl`, `.ndjson`, `.clef`). */
export const isLogName = (name: string) => readerKindOf(name) === 'log';

/** Gives a log's items: one line of JSON lines reads as its object, an item as any other line's. */
export const logItems = (name: string, value: unknown): unknown =>
	isLogName(name) && isPlainObject(value) ? [value] : value;
