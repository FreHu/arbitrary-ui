import { describe, expect, it } from 'vitest';
import { exampleText } from '../../examples-testing';
import { parseLog } from './logs';

describe('parseLog', () => {
	it('names the lines of a JSON-lines log that open an object and stop partway', () => {
		const log = parseLog(
			'{"id":1}\n{"id":2,"pay":\n\nsignal: killed\n  {"id":3\n{"id":4}\n{"id":5}\n{"id":6}\n{"id":7}\n{"id":8}\n'
		);
		expect(log?.cut).toEqual([
			{ row: 1, line: 2 },
			{ row: 3, line: 5 }
		]);
		expect(parseLog('{"id":1}\n{"id":2}\ndone\n')?.cut).toBeUndefined();
	});

	it('JSON lines with a banner line: rows for both, pino levels as written and named by options', () => {
		const text =
			'Starting app v1.2.3...\n'
			+ '{"level":30,"time":1761552000000,"msg":"listening","port":8080}\n'
			+ '{"level":50,"time":1761552002000,"msg":"db down"}\n';
		const log = parseLog(text)!;
		expect(log.format).toBe('json');
		expect(log.rows).toEqual([
			{ message: 'Starting app v1.2.3...' },
			{
				level: 30,
				time: 1761552000000,
				msg: 'listening',
				port: 8080
			},
			{
				level: 50,
				time: 1761552002000,
				msg: 'db down'
			}
		]);
		expect(log.options).toEqual({
			'$[].level': {
				format: 'chip',
				values: {
					10: 'trace',
					20: 'debug',
					30: 'info',
					40: 'warn',
					50: 'error',
					60: 'fatal'
				}
			}
		});
		expect(text.slice(log.ranges[2].start, log.ranges[2].end)).toBe(
			'{"level":50,"time":1761552002000,"msg":"db down"}'
		);
	});

	it('levels that aren’t all pino’s state no names', () => {
		expect(
			parseLog('{"level":30,"msg":"a"}\n{"level":7,"msg":"b"}\n')!.options
		).toEqual({});
		expect(
			parseLog('{"level":"info","msg":"a"}\n{"level":"warn","msg":"b"}\n')!
				.options
		).toEqual({});
		expect(parseLog('level=info msg=a\nlevel=warn msg=b\n')!.options).toEqual(
			{}
		);
	});

	it('a long JSON line parsed again keeps its pino level as written, its name stated', () => {
		const long = `{"level":30,"msg":"${'x'.repeat(20_000)}"}`;
		const text = `${long}\n{"level":50,"msg":"db down"}\n`;
		parseLog(text);
		const again = parseLog(text)!;
		expect(again.rows.map((r) => r.level)).toEqual([30, 50]);
		expect(again.options['$[].level']).toBeDefined();
	});

	it('logfmt: pairs, quoted values, numbers', () => {
		const log = parseLog(
			'time=2026-10-27T10:00:00Z level=info msg="request done" status=200 dur=12ms\n'
				+ 'time=2026-10-27T10:00:01Z level=error msg="db \\"pay\\" timeout" status=500\n'
		)!;
		expect(log.format).toBe('logfmt');
		expect(log.rows[1]).toEqual({
			time: '2026-10-27T10:00:01Z',
			level: 'error',
			msg: 'db "pay" timeout',
			status: 500
		});
		expect(log.rows[0].dur).toBe('12ms');
	});

	it('logfmt: a quoted value JSON refuses keeps its backslashes as written', () => {
		const log = parseLog(
			'level=info msg="ok" status=200\n'
				+ 'level=error msg="cannot open C:\\data\\x.csv" status=500\n'
				+ 'level=warn msg="bad byte \\x00 in \\"name\\"" status=400\n'
		)!;
		expect(log.format).toBe('logfmt');
		expect(log.rows[1].msg).toBe('cannot open C:\\data\\x.csv');
		expect(log.rows[2].msg).toBe('bad byte \\x00 in "name"');
	});

	it('logfmt: a __proto__ key is a field like any other', () => {
		const log = parseLog(
			'level=info __proto__=x msg=a\nlevel=warn __proto__=y msg=b\n'
		)!;
		expect(log.format).toBe('logfmt');
		expect(Object.keys(log.rows[0])).toEqual(['level', '__proto__', 'msg']);
		expect(log.rows[1]['__proto__']).toBe('y');
	});

	it('Apache and Nginx access logs, common and combined', () => {
		const log = parseLog(
			'203.0.113.7 - - [27/Oct/2026:10:00:00 +0000] "GET /index.html HTTP/1.1" 200 5123 "-" "Mozilla/5.0"\n'
				+ '198.51.100.2 - frank [27/Oct/2026:10:00:02 +0100] "POST /api/login HTTP/1.1" 401 - "https://example.com/" "curl/8.4"\n'
		)!;
		expect(log.format).toBe('access');
		expect(log.rows).toEqual([
			{
				time: '2026-10-27T10:00:00+00:00',
				client: '203.0.113.7',
				method: 'GET',
				path: '/index.html',
				protocol: 'HTTP/1.1',
				status: 200,
				bytes: 5123,
				userAgent: 'Mozilla/5.0'
			},
			{
				time: '2026-10-27T10:00:02+01:00',
				client: '198.51.100.2',
				user: 'frank',
				method: 'POST',
				path: '/api/login',
				protocol: 'HTTP/1.1',
				status: 401,
				bytes: 0,
				referrer: 'https://example.com/',
				userAgent: 'curl/8.4'
			}
		]);
	});

	it('syslog, both RFCs; severity from the priority', () => {
		const old = parseLog(
			'Oct 27 10:00:00 web1 sshd[4242]: Accepted publickey for deploy\n'
				+ 'Oct 27 10:00:03 web1 CRON[4300]: (root) CMD (run-parts)\n'
		)!;
		expect(old.format).toBe('syslog');
		expect(old.rows[0]).toEqual({
			time: 'Oct 27 10:00:00',
			host: 'web1',
			app: 'sshd',
			pid: 4242,
			message: 'Accepted publickey for deploy'
		});
		const modern = parseLog(
			'<34>1 2026-10-27T10:00:00Z web1 su - ID47 - su root failed\n'
				+ '<165>1 2026-10-27T10:00:05Z web1 app 81 - [meta x="1"] started\n'
		)!;
		expect(modern.rows.map((r) => [r.level, r.app, r.message])).toEqual([
			['critical', 'su', 'su root failed'],
			['notice', 'app', 'started']
		]);
	});

	describe('the details a syslog line has in brackets', () => {
		const rowsOf = (...details: string[]) =>
			parseLog(
				details
					.map((d) => `<34>1 2026-10-27T10:00:00Z web1 shop 71 LOGIN ${d}`)
					.join('\n')
			)!.rows;
		const HEAD = {
			time: '2026-10-27T10:00:00Z',
			level: 'critical',
			host: 'web1',
			app: 'shop',
			pid: '71',
			msgId: 'LOGIN'
		};
		it('are fields of their own, after the message', () => {
			const [first, second] = rowsOf(
				'[user@32473 email="ann@example.com" id="7"][req ip="192.0.2.1"] signed in',
				'- signed out'
			);
			expect(first).toEqual({
				...HEAD,
				message: 'signed in',
				email: 'ann@example.com',
				id: '7',
				ip: '192.0.2.1'
			});
			expect(Object.keys(first).slice(-4)).toEqual([
				'message',
				'email',
				'id',
				'ip'
			]);
			expect(second).toEqual({ ...HEAD, message: 'signed out' });
		});
		it('have their group before a name taken, or one in two groups, on every line', () => {
			const rows = rowsOf(
				'[user host="a" id="1"][order id="2"] x',
				'[order id="3"] y'
			);
			expect(rows[0]).toMatchObject({
				host: 'web1',
				'user.host': 'a',
				'user.id': '1',
				'order.id': '2'
			});
			expect(rows[1]).toEqual({ ...HEAD, message: 'y', 'order.id': '3' });
		});
		it('are a list where one group repeats a name, and true for a group alone', () => {
			expect(
				rowsOf('[req ip="1.1.1.1" ip="2.2.2.2"][retry] x', '- y')[0]
			).toEqual({
				...HEAD,
				message: 'x',
				ip: ['1.1.1.1', '2.2.2.2'],
				retry: true
			});
		});
		it('keep brackets and quotes written in them, as RFC 5424 escapes them', () => {
			expect(
				rowsOf(String.raw`[a note="say \"hi\" [1\] c:\\x"] done`, '- y')[0]
			).toEqual({
				...HEAD,
				message: 'done',
				note: String.raw`say "hi" [1] c:\x`
			});
		});
		it('stay in the message where they are cut short or no such details', () => {
			for (const rest of ['[user email="ann', '[main] started', '[a b=1] x'])
				expect(rowsOf(rest, '- y')[0]).toEqual({ ...HEAD, message: rest });
		});
	});

	it('the second field of an access log, where it holds something', () => {
		const line = (ident: string) =>
			`192.0.2.7 ${ident} ann [30/Dec/2026:10:00:00 +0100] "GET /a HTTP/1.1" 200 512`;
		const { rows } = parseLog(`${line('bob')}\n${line('-')}`)!;
		expect(rows.map((r) => r.ident)).toEqual(['bob', undefined]);
		expect(rows[1]).not.toHaveProperty('ident');
	});

	it('plain lines: thread and logger taken out, a stack trace kept with its error', () => {
		const text =
			'2026-10-27 10:00:00,123 INFO  [main] c.e.App - Started in 2.1 s\n'
			+ '2026-10-27 10:00:05,456 ERROR [http-1] c.e.Pay - Payment failed\n'
			+ 'java.lang.IllegalStateException: boom\n'
			+ '\tat c.e.Pay.charge(Pay.java:42)\n';
		const log = parseLog(text)!;
		expect(log.format).toBe('plain');
		expect(log.rows).toEqual([
			{
				time: '2026-10-27T10:00:00.123',
				level: 'info',
				thread: 'main',
				logger: 'c.e.App',
				message: 'Started in 2.1 s'
			},
			{
				time: '2026-10-27T10:00:05.456',
				level: 'error',
				thread: 'http-1',
				logger: 'c.e.Pay',
				message:
					'Payment failed\njava.lang.IllegalStateException: boom\n\tat c.e.Pay.charge(Pay.java:42)'
			}
		]);
		expect(text.slice(log.ranges[1].start, log.ranges[1].end)).toMatch(
			/^2026-10-27 10:00:05,456 ERROR.*Pay.java:42\)$/s
		);
	});

	it.each([
		['logs-and-formats/json-lines.log', 'json', 160],
		['logs-and-formats/access-log.log', 'access', 220],
		['blocks/more-formats/syslog.log', 'syslog', 90],
		['blocks/more-formats/java-app.log', 'plain', 70],
		['blocks/more-formats/logfmt.log', 'logfmt', 120]
	])(
		'the %s example reads as %s, %i entries, each with a level, status or app',
		async (file, format, n) => {
			const text = await exampleText(file);
			const log = parseLog(text)!;
			expect([log.format, log.rows.length]).toEqual([format, n]);
			// Classic syslog lines have a severity only under a priority: their app says what they are.
			const tagged = log.rows.filter((r) => r.level ?? r.status ?? r.app);
			expect(tagged.length).toBeGreaterThanOrEqual(n - 3);
		}
	);

	it('keeps every letter around a progress bar, which redraws itself with a bare carriage return', () => {
		const text =
			'2026-10-27 10:00:00 INFO start\n10%\rStep two done\r\n2026-10-27 10:00:01 INFO end\n';
		const log = parseLog(text)!;
		expect(log.rows.map((r) => r.message)).toEqual([
			'start\n10%\nStep two done',
			'end'
		]);
		expect(log.ranges.map((r) => text.slice(r.start, r.end))).toEqual([
			'2026-10-27 10:00:00 INFO start\n10%\rStep two done',
			'2026-10-27 10:00:01 INFO end'
		]);
	});

	it('reads a log whose every line ends at a bare carriage return', () => {
		const line = '2026-10-27 10:00:00 INFO step';
		for (const end of ['', '\r', '\n']) {
			const log = parseLog(`${line}\r${line}\r${line}${end}`);
			expect([log?.format, log?.rows.length]).toEqual(['plain', 3]);
		}
	});

	it('reads a log whose redraws are its entries, as a training script prints over itself', () => {
		const steps = Array.from(
			{ length: 100 },
			(_, i) => `step=${i + 1} loss=0.${i} acc=0.${i}`
		).join('\r');
		const log = parseLog(`${steps}\nSaved\n`);
		expect([log?.format, log?.rows.length]).toEqual(['logfmt', 101]);
	});

	it('not a log: CSV, prose, a single line', () => {
		expect(parseLog('id,total\n1,5\n2,7')).toBeUndefined();
		expect(
			parseLog('Dear Ann,\nthanks for the files.\nBest, Bob')
		).toBeUndefined();
		expect(parseLog('time=1 level=info')).toBeUndefined();
	});
});
