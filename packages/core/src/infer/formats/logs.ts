/**
 * Reads log files as rows: one entry per line in the formats logs are written in, or several lines for
 * an entry that runs on (a stack trace under its error). Detection looks at the first lines; a
 * line the format doesn't fit still shows, as a message, rather than failing the file.
 *
 * - JSON lines: pino, bunyan, zap, Serilog, Docker, ECS. Numeric pino levels stay numbers, shown by
 *   their names through the options the log states (pinoLevelOptions).
 * - logfmt: `time=… level=info msg="request done" status=200` (Heroku, Go).
 * - Common and Combined Log Format: Apache and Nginx access logs.
 * - syslog: RFC 3164 (`Oct 27 10:00:00 web1 sshd[42]: …`) and RFC 5424 (`<34>1 2026-…`).
 * - Plain lines: `2026-10-27 10:00:00,123 ERROR [main] c.e.App - message`, Java, Python, .NET.
 * - A clock time, a source in brackets, a message, as dev tools write them: `2:39:25 AM [vite] …`
 *   (Vite), `[14:02:11] Starting 'build'…` (Gulp).
 */
import { readerKindOf } from '../file-names';
import { setOwn } from '../record';
import { isPlainObject, NUMBER, twoDigits } from '../guards';
import { jsonString, parseJsonStringFresh, stringify } from '../json';
import { EACH, pathPattern, type AuiOptions } from '../aui';

export type LogFormat =
	'json' | 'logfmt' | 'access' | 'syslog' | 'plain' | 'clock';

export interface ParsedLog {
	format: LogFormat;
	rows: Record<string, unknown>[];
	/** Holds where each row's lines sit in the text, for jumping between the two. */
	ranges: { start: number; end: number }[];
	/** Holds the options the log states about how its fields show (pinoLevelOptions); empty for none. */
	options: AuiOptions;
}

type LineReader = (line: string) => Record<string, unknown> | undefined;

/** Below this share of the first lines, a format is a coincidence, not the file's. */
const SHARE = 0.6;
const SAMPLE = 50;

export function parseLog(text: string): ParsedLog | undefined {
	const lines = splitLines(text);
	const sample = lines.filter((l) => l.text.trim()).slice(0, SAMPLE);
	if (sample.length < 2) return undefined;
	const format = (Object.keys(READERS) as LogFormat[]).find((f) => {
		const matched = sample.filter((l) => READERS[f](l.text)).length;
		// A stack trace's lines don't count against a format whose entries run on: it starts the
		// file and repeats.
		return RUNS_ON.has(f)
			? !!READERS[f](sample[0].text) && matched >= 2
			: matched >= sample.length * SHARE;
	});
	if (!format) return undefined;
	const read = READERS[format];
	const rows: Record<string, unknown>[] = [];
	const ranges: ParsedLog['ranges'] = [];
	for (const l of lines) {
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
		rows.push({ message: l.text });
		ranges.push({ start: l.start, end: l.end });
	}
	if (format === 'json') clefEvents(rows);
	return {
		format,
		rows,
		ranges,
		options: format === 'json' ? pinoLevelOptions(rows) : {}
	};
}

/** Lists the formats whose entries run on over lines that don't start a new one. */
const RUNS_ON = new Set<LogFormat>(['plain', 'clock', 'syslog']);

function splitLines(text: string) {
	const out: { text: string; start: number; end: number }[] = [];
	const re = /[^\r\n]*/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(text))) {
		out.push({
			text: m[0],
			start: m.index,
			end: m.index + m[0].length
		});
		re.lastIndex =
			m.index + m[0].length + (text[m.index + m[0].length] === '\r' ? 2 : 1);
		if (re.lastIndex > text.length) break;
	}
	return out;
}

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
const RFC5424 =
	/^<(\d{1,3})>1 (\S+) (\S+) (\S+) (\S+) (\S+) (-|\[.*?\](?:\[.*?\])*)(?: (.*))?$/;
const RFC3164 =
	/^(?:<(\d{1,3})>)?([A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d) (\S+) ([^\s:[]+)(?:\[(\d+)\])?: ?(.*)$/;
const syslog: LineReader = (line) => {
	let m = RFC5424.exec(line);
	if (m) {
		const out: Record<string, unknown> = {
			time: m[2],
			level: SEVERITIES[Number(m[1]) % 8],
			host: m[3],
			app: m[4],
			pid: m[5],
			msgId: m[6],
			message: m[8] ?? ''
		};
		for (const [k, v] of Object.entries(out)) if (v === '-') delete out[k];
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

/** Names the columns CLEF's own fields read as; the other `@` fields stay as written. */
const CLEF_FIELDS: Record<string, string> = {
	'@i': 'eventId',
	'@tr': 'traceId',
	'@sp': 'spanId',
	'@ps': 'parentSpanId',
	'@st': 'start'
};

/** Matches a message template's hole: `{Name}`, `{@Name}`, `{$Name}`, `{Name:x8}`, `{Name,10}`; `{{` and `}}` are braces. */
const HOLE = /\{\{|\}\}|\{([@$]?)([\w.]+)(,-?\d+)?(:[^}]*)?\}/g;

/**
 * Fills a message template from an event's fields, as Serilog renders it. A hole with a format
 * (`{N:x8}`) takes the text Serilog wrote for it in `@r`, in order; text as itself, the rest as JSON, an integer past 2^53 in its digits.
 */
function rendered(template: string, event: Record<string, unknown>): string {
	const renderings = Array.isArray(event['@r']) ? event['@r'] : [];
	let formatted = 0;
	return template.replace(HOLE, (hole, _how, name: string, _width, format) => {
		if (hole === '{{') return '{';
		if (hole === '}}') return '}';
		if (format !== undefined && formatted < renderings.length)
			return String(renderings[formatted++]);
		if (!(name in event)) return hole;
		const v = event[name];
		return typeof v === 'string' ? v : stringify(v);
	});
}

/**
 * Reads Serilog's compact JSON events (CLEF) as log rows, in place: every line has `@t`, and some a
 * template (`@mt`) or a message (`@m`). Each event's time, level (Information when left out, as
 * CLEF does), message (the template filled in, or `@m`), exception, template, then its trace fields
 * and its own properties.
 */
export function clefEvents(rows: Record<string, unknown>[]) {
	if (
		!rows.length
		|| !rows.every((r) => typeof r['@t'] === 'string')
		|| !rows.some((r) => '@mt' in r || '@m' in r)
	)
		return;
	rows.forEach((event, i) => {
		const template =
			typeof event['@mt'] === 'string' ? event['@mt'] : undefined;
		const out: Record<string, unknown> = {
			time: event['@t'],
			level: event['@l'] ?? 'Information',
			message:
				event['@m']
				?? (template === undefined ? undefined : rendered(template, event))
		};
		if (event['@x'] !== undefined) out.exception = event['@x'];
		if (template !== undefined) out.template = template;
		for (const [key, value] of Object.entries(event)) {
			if (['@t', '@l', '@m', '@mt', '@x', '@r'].includes(key)) continue;
			out[CLEF_FIELDS[key] ?? key] = value;
		}
		rows[i] = out;
	});
}

/** Tells whether a name says a log: `.log`, or JSON lines (`.jsonl`, `.ndjson`, `.clef`). */
export const isLogName = (name: string) => readerKindOf(name) === 'log';
