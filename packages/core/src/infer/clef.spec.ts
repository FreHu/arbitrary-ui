// Serilog's compact JSON logs (CLEF): one event per line, its own fields named with `@`. Events made
// up in the shapes CLEF's format documents.
import { describe, expect, it } from 'vitest';
import { parseResponse } from './wire';

const CLEF = [
	'{"@t":"2026-10-12T04:20:58.05Z","@mt":"Order {OrderId} shipped to {@Customer}","OrderId":1042,"Customer":{"Name":"Ann"}}',
	'{"@t":"2026-10-12T04:20:58.06Z","@mt":"Number {N:x8}","@r":["0000002a"],"N":42}',
	'{"@t":"2026-10-12T04:20:58.07Z","@mt":"Payment failed","@l":"Error","@x":"System.TimeoutException: The call timed out","@tr":"7d4dedcc73b1","@sp":"1111"}',
	'{"@t":"2026-10-12T04:20:58.08Z","@m":"Cache warmed","@l":"Debug"}'
].join('\n');

const events = () =>
	parseResponse(CLEF, 'app.clef').value as Record<string, unknown>[];

describe('CLEF', () => {
	it('reads as log rows: time, level, the message filled in, the exception, then the event’s own fields', () => {
		const [shipped, , failed, warmed] = events();
		expect(shipped).toEqual({
			time: '2026-10-12T04:20:58.05Z',
			level: 'Information',
			message: 'Order 1042 shipped to {"Name":"Ann"}',
			template: 'Order {OrderId} shipped to {@Customer}',
			OrderId: 1042,
			Customer: { Name: 'Ann' }
		});
		expect(failed).toMatchObject({
			level: 'Error',
			message: 'Payment failed',
			exception: 'System.TimeoutException: The call timed out',
			traceId: '7d4dedcc73b1',
			spanId: '1111'
		});
		expect(warmed).toMatchObject({ level: 'Debug', message: 'Cache warmed' });
	});

	it('fills in an integer past 2^53 with its digits, alone or in an object', () => {
		const [event] = parseResponse(
			'{"@t":"2026-10-12T04:20:58.05Z","@mt":"Order {OrderId} for {@Ids}","OrderId":9007199254740993,"Ids":{"a":9007199254740995}}\n'
				+ '{"@t":"2026-10-12T04:20:58.06Z","@m":"Done"}\n',
			'app.clef'
		).value as Record<string, unknown>[];
		expect(event.message).toBe(
			'Order 9007199254740993 for {"a":9007199254740995}'
		);
	});

	it('a hole with a format takes the text Serilog rendered for it', () => {
		expect(events()[1].message).toBe('Number 0000002a');
	});

	it('is read as a log by its name, and as one when pasted', () => {
		expect(parseResponse(CLEF, 'app.clef').log).toBe('json');
		expect((parseResponse(CLEF).value as unknown[])[0]).toHaveProperty(
			'message'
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
