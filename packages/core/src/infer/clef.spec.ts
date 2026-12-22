// Serilog's compact JSON logs (CLEF): one event per line, its own fields named with `@`. Events made
// up in the shapes CLEF's format documents.
import { describe, expect, it } from 'vitest';
import type { AuiOptions } from './aui';
import { withClefNames } from './formats/clef';
import { cols } from './infer-testing';
import { schemaFromData } from './schema/schema-from-data';
import { shownTable, readAsShown } from './shown-table';
import { ShownTexts } from './shown-texts';
import { parseResponse } from './wire';

const CLEF = [
	'{"@t":"2026-10-12T04:20:58.05Z","@mt":"Order {OrderId} shipped to {@Customer}","OrderId":1042,"Customer":{"Name":"Ann"}}',
	'{"@t":"2026-10-12T04:20:58.06Z","@mt":"Number {N:x8}","@r":["0000002a"],"N":42}',
	'{"@t":"2026-10-12T04:20:58.07Z","@mt":"Payment failed","@l":"Error","@x":"System.TimeoutException: The call timed out","@tr":"7d4dedcc73b1","@sp":"1111"}',
	'{"@t":"2026-10-12T04:20:58.08Z","@m":"Cache warmed","@l":"Debug"}'
].join('\n');

const events = () =>
	parseResponse(CLEF, 'app.clef').value as Record<string, unknown>[];

/** Reads a log and gives its table as the page draws it, the aui options over what the log states. */
function table(text = CLEF, auiOptions: AuiOptions = {}) {
	const { value, comments } = parseResponse(text, 'app.clef');
	const own = withClefNames(auiOptions, comments);
	const { doc, optionsAt } = readAsShown(value, own, comments);
	const shown = shownTable(doc, undefined, undefined, [], optionsAt)!;
	return {
		columns: shown.columns,
		problems: shown.formulaProblems,
		cells: shown.rows.map((r) => r.cells),
		optionsAt
	};
}

describe('CLEF', () => {
	it('keeps each event as written', () => {
		expect(events()).toEqual(
			CLEF.split('\n').map((l) => JSON.parse(l) as unknown)
		);
	});

	it('shows time, level, the message filled in, then the event’s fields, each by its name', () => {
		const { problems, cells, optionsAt } = table();
		expect(problems).toEqual([]);
		expect(optionsAt([])?.columns).toEqual([
			'@t',
			'level',
			'message',
			'@mt',
			'...'
		]);
		expect(cells.map((c) => [c.level, c.message])).toEqual([
			['Information', 'Order 1042 shipped to {"Name":"Ann"}'],
			['Information', 'Number 0000002a'],
			['Error', 'Payment failed'],
			['Debug', 'Cache warmed']
		]);
		const labels = ['@t', '@mt', '@x', '@tr', '@sp', 'message', 'level'].map(
			(c) => optionsAt([0, c])?.label
		);
		expect(labels).toEqual([
			'Time',
			'Template',
			'Exception',
			'Trace ID',
			'Span ID',
			'Message',
			'Level'
		]);
		expect(['@l', '@m', '@r'].map((c) => optionsAt([0, c])?.hidden)).toEqual([
			true,
			true,
			true
		]);
	});

	it('gives a schema of what the file holds', () => {
		const fields = Object.keys(
			(schemaFromData(events()).schema as { items: { properties: object } })
				.items.properties
		);
		expect(fields).toContain('@t');
		expect(fields).not.toContain('time');
		expect(fields).not.toContain('level');
	});

	it('leaves a name to an event’s own field that has it, the log’s field under its own', () => {
		const { cells, optionsAt } = table(
			'{"@t":"2026-10-12T04:20:58Z","@mt":"At {time}","@l":"Error","time":5,"level":"high"}\n{"@t":"2026-10-12T04:20:59Z","@mt":"b","time":6,"level":"low"}\n'
		);
		expect(cells[0]).toMatchObject({ level: 'high', time: 5, '@l': 'Error' });
		expect(cells[0].message).toBe('At 5');
		expect(optionsAt([0, '@t'])?.label).toBeUndefined();
		expect(optionsAt([0, '@l'])?.hidden).toBeUndefined();
	});

	it('follows an aui file that calls the fields by their names here, its formulas beside the log’s', () => {
		const { cells, optionsAt, problems } = table(CLEF, {
			$: {
				columns: cols('time', 'level', 'traceId', 'late'),
				sort: [{ by: cols('time')[0], dir: 'desc' }],
				compute: { late: 'date(time) > date("2026-10-01")' }
			},
			'$[].time': { dateFormat: 'time' },
			traceId: { hidden: true }
		});
		expect(problems).toEqual([]);
		expect(optionsAt([])?.columns).toEqual(['@t', 'level', '@tr', 'late']);
		expect(cells[2]).toMatchObject({ level: 'Error', late: true });
		expect(optionsAt([])?.sort).toEqual([{ by: '@t', dir: 'desc' }]);
		expect(optionsAt([0, '@t'])).toMatchObject({
			label: 'Time',
			dateFormat: 'time'
		});
		expect(optionsAt([0, '@tr'])?.hidden).toBe(true);
		// Another file's `time` is its own.
		const other = { time: { dateFormat: 'time' } } as AuiOptions;
		expect(withClefNames(other, undefined)).toBe(other);
	});

	it('finds a message by the words it shows', () => {
		const { value, comments } = parseResponse(CLEF, 'app.clef');
		const { optionsAt } = readAsShown(value, {}, comments);
		const texts = new ShownTexts(value, {
			format: { locale: 'en-US', timeZone: 'UTC' },
			optionsAt
		}).step();
		expect(texts).toContain('Order 1042 shipped to {"Name":"Ann"}');
		expect(texts).toContain('Number 0000002a');
	});

	it('fills in an integer past 2^53 with its digits, alone or in an object', () => {
		const { cells } = table(
			'{"@t":"2026-10-12T04:20:58.05Z","@mt":"Order {OrderId} for {@Ids}","OrderId":9007199254740993,"Ids":{"a":9007199254740995}}\n'
				+ '{"@t":"2026-10-12T04:20:58.06Z","@m":"Done"}\n'
		);
		expect(cells[0].message).toBe(
			'Order 9007199254740993 for {"a":9007199254740995}'
		);
	});

	it('is read as a log by its name, and as one when pasted', () => {
		expect(parseResponse(CLEF, 'app.clef').log).toBe('json');
		expect(parseResponse(CLEF).comments).toEqual(
			parseResponse(CLEF, 'app.clef').comments
		);
	});

	it('leaves JSON lines that only have a time in @t as written', () => {
		const rows = parseResponse(
			'{"@t":"x","a":1}\n{"@t":"y","a":2}\n',
			'a.jsonl'
		).value as Record<string, unknown>[];
		expect(rows[0]).toEqual({ '@t': 'x', a: 1 });
	});
});
