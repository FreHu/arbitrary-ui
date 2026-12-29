import { describe, expect, it } from 'vitest';
import { listOf, t } from '../i18n/language.svelte';
import { isPlainJson, parseResponse } from './wire';

describe('parseResponse', () => {
	it('bare JSON as is', () => {
		expect(parseResponse('{"a":1}')).toEqual({ value: { a: 1 } });
	});
	const chunk = (s: string) =>
		`${new TextEncoder().encode(s).length.toString(16)}\r\n${s}\r\n`;

	it('HTTP chunked encoding left in the body (Reddit Matrix sync)', () => {
		const json = `{"next_batch":"${'s'.repeat(400)}","note":"žluťoučký"}`;
		const r = parseResponse(chunk(json));
		expect(r.value).toMatchObject({ note: 'žluťoučký' });
		expect(r.framing).toBe(t('wire.httpChunks'));
	});
	it('a value split across chunks, sizes with hex letters, a final 0', () => {
		const json = `{"items":[${'1,'.repeat(300)}2]}`;
		const body = `${chunk(json.slice(0, 250)) + chunk(json.slice(250))}0\r\n\r\n`;
		expect(body).toMatch(/^fa\r\n/);
		expect(
			(parseResponse(body).value as { items: number[] }).items
		).toHaveLength(301);
	});
	it('a size line that does not match its chunk: the size is dropped', () => {
		const r = parseResponse('375\n{"next_batch":"s1","rooms":{}}\n');
		expect(r.value).toEqual({ next_batch: 's1', rooms: {} });
		expect(r.framing).toBe(t('wire.sizePrefixed'));
	});
	it('guarded and chunked (Google batchexecute)', () => {
		const r = parseResponse(
			`)]}'\n\n24\n[["wrb.fr","x",null]]\n8\n[["di",9]]\n`
		);
		expect(r.value).toEqual([[['wrb.fr', 'x', null]], [['di', 9]]]);
		expect(r.framing).toBe(
			listOf(
				[t('wire.afterGuard', { guard: ")]}'" }), t('wire.sizePrefixed')],
				'unit'
			)
		);
	});
	it('guards alone', () => {
		expect(parseResponse(`)]}'\n{"a":1}`).value).toEqual({ a: 1 });
		expect(parseResponse('for (;;);{"a":1}').value).toEqual({ a: 1 });
		expect(parseResponse('while(1);[1]').value).toEqual([1]);
	});
	it('one value per line', () => {
		const r = parseResponse('{"n":1}\n{"n":2}\n');
		expect(r.value).toEqual([{ n: 1 }, { n: 2 }]);
		expect(r.framing).toBe(t('wire.valuePerLine'));
	});
	it('says nothing of a value per line where the file’s name says so, and the rest still', () => {
		for (const name of ['app.jsonl', 'app.ndjson', 'events.clef', 'app.log']) {
			const r = parseResponse('{"n":1}\n{"n":2}\n', name);
			expect(r.value, name).toEqual([{ n: 1 }, { n: 2 }]);
			expect(r.framing, name).toBeUndefined();
			// Still not the text read as bare JSON: a worker reads it again from the value.
			expect(isPlainJson(r), name).toBe(false);
		}
		const texts = parseResponse('"a"\n"b"\n', 'names.jsonl');
		expect([texts.value, texts.framing]).toEqual([['a', 'b'], undefined]);
		// A name that says one JSON document, or none, is told.
		expect(parseResponse('{"n":1}\n{"n":2}\n', 'data.json').framing).toBe(
			t('wire.valuePerLine')
		);
		// A guard is news whatever the name.
		expect(parseResponse(`)]}'\n{"n":1}\n{"n":2}\n`, 'app.jsonl').framing).toBe(
			t('wire.afterGuard', { guard: ")]}'" })
		);
	});
	it('still rejects what is not JSON', () => {
		expect(() => parseResponse('<html>\n<body>')).toThrow();
		expect(() => parseResponse('{"a":')).toThrow();
	});
});

describe('logs', () => {
	it('syslog reads as a log, not as YAML mappings; JSON lines survive a banner line', () => {
		const sys = parseResponse(
			'Oct 27 10:00:00 web1 sshd[4242]: Accepted publickey\nOct 27 10:00:03 web1 CRON[4300]: (root) CMD\n'
		);
		expect(sys.log).toBe('syslog');
		expect((sys.value as unknown[]).length).toBe(2);
		const json = parseResponse('booting\n{"msg":"a"}\n{"msg":"b"}\n');
		expect(json).toMatchObject({
			log: 'json',
			value: [{ message: 'booting' }, { msg: 'a' }, { msg: 'b' }]
		});
	});
	it('pure JSON lines read as a log too: pino’s numeric levels as written, named under the reader’s options', () => {
		const r = parseResponse(
			'{"level":30,"msg":"up"}\n{"level":50,"msg":"down"}\n'
		);
		expect(r).toMatchObject({
			framing: t('wire.valuePerLine'),
			log: 'json',
			value: [
				{ level: 30, msg: 'up' },
				{ level: 50, msg: 'down' }
			],
			comments: {
				'$[].level': {
					format: 'chip',
					values: { 30: 'info', 50: 'error' }
				}
			}
		});
		// After a banner line, through parseLog: the same options.
		expect(
			parseResponse(
				'booting\n{"level":30,"msg":"up"}\n{"level":60,"msg":"x"}\n'
			).comments
		).toMatchObject({ '$[].level': { values: { 60: 'fatal' } } });
		expect(
			parseResponse('{"level":"info","msg":"up"}\n{"level":"warn","msg":"x"}\n')
		).not.toHaveProperty('comments');
	});
});

describe('CSV and TSV', () => {
	it('pasted rows with a header read as a table, before YAML could take them for a mapping', () => {
		expect(parseResponse('id,title\n1,Ann: CEO\n2,Bob: CTO\n')).toEqual({
			value: [
				{ id: 1, title: 'Ann: CEO' },
				{ id: 2, title: 'Bob: CTO' }
			],
			csv: ','
		});
		expect(parseResponse('a\tb\n1\t2').csv).toBe('\t');
	});

	it('states the headings written for readers and the decimals written, under the reader’s options', () => {
		expect(
			parseResponse('Value (CZK),qty\n1004.40,3\n148.00,12\n').comments
		).toEqual({
			'$[]["Value (CZK)"]': { label: 'Value (CZK)', sourceDecimals: 2 }
		});
		expect(
			parseResponse('order_id,total\n1,12.5\n2,3.25\n')
		).not.toHaveProperty('comments');
	});
});

describe('markdown', () => {
	it('states each table’s headings as written, and the decimals written', () => {
		const r = parseResponse(
			'# Stock\n\n| Date | Value (CZK) | qty |\n|---|---|---|\n| 2024-01-01 | 1004.40 | 3 |\n| 2024-01-02 | 148.00 | 12 |\n',
			'stock.md'
		);
		expect(r.comments).toEqual({
			'$.blocks[1].rows[]["Value (CZK)"]': {
				label: 'Value (CZK)',
				sourceDecimals: 2
			},
			'$.blocks[1].rows[].qty': { label: 'qty' }
		});
	});
});

describe('JSON', () => {
	it('states no decimals: its numbers are values, not text, once read', () => {
		expect(parseResponse('[{"value":1004.40},{"value":148.00}]')).toEqual({
			value: [{ value: 1004.4 }, { value: 148 }]
		});
	});
});

describe('YAML', () => {
	it('an object or list reads as YAML', () => {
		expect(
			parseResponse('# app\nname: web\nports:\n  - 80\n  - 443\n', 'app.yaml')
		).toEqual({
			value: { name: 'web', ports: [80, 443] },
			yaml: true,
			// Right above the key, with no blank line between, a comment describes it.
			comments: { '$.name': { description: 'app' } }
		});
	});
	it('core schema: dates and yes stay strings, 01234 is 1234; big integers stay exact', () => {
		expect(
			parseResponse(
				'when: 2024-05-01\nok: yes\nzip: 01234\nid: 12345678901234567890\nn: 42\n',
				'a.yaml'
			).value
		).toEqual({
			when: '2024-05-01',
			ok: 'yes',
			zip: 1234,
			id: 12345678901234567890n,
			n: 42
		});
	});
	it('several documents become a list', () => {
		expect(parseResponse('kind: A\n---\nkind: B\n', 'a.yml').value).toEqual([
			{ kind: 'A' },
			{ kind: 'B' }
		]);
	});
	it('a log whose lines open with a bracket shows its lines, whatever they are', () => {
		for (const text of [
			'[INFO] Scanning for projects...\n[INFO] BUILD SUCCESS\n',
			'[    0.000000] Linux version 6.1\n[    0.004000] Command line: ro\n',
			'{thread 1} started\n'
		]) {
			expect(parseResponse(text, 'maven.log').value).toBeDefined();
			expect(() => parseResponse(text), 'being typed').toThrow();
		}
		expect(parseResponse('[INFO] Scanning...\n', 'a.log').value).toBe(
			'[INFO] Scanning...\n'
		);
	});
	it('half-typed JSON stays a JSON error instead of passing as YAML', () => {
		expect(() => parseResponse('{"a": }')).toThrow(/JSON/);
		expect(() => parseResponse('[1, 2')).toThrow(/JSON/);
	});
	it('broken YAML reports where', () => {
		expect(() => parseResponse('a: 1\n  b: 2\n', 'a.yaml')).toThrow(
			/at line 1, column 4/
		);
	});
	it('a directive says text with no name is YAML', () => {
		expect(parseResponse('%YAML 1.2\n---\nname: web\n')).toMatchObject({
			value: { name: 'web' },
			yaml: true
		});
	});
	it('a file named as YAML that holds one scalar shows as its text', () => {
		expect(parseResponse('hello', 'a.yaml')).toEqual({
			value: 'hello',
			comments: { $: { format: 'text' } }
		});
	});
});

describe('text with no name to say what it is', () => {
	const asText = (text: string) => ({
		value: text,
		comments: { $: { format: 'text' } }
	});
	it('is never guessed to be YAML', () => {
		const yaml = 'name: web\nports:\n  - 80\n';
		expect(parseResponse(yaml)).toEqual(asText(yaml));
		expect(parseResponse(yaml, 'Untitled-1')).toEqual(asText(yaml));
	});
	it('prose with colons shows as text, not as broken YAML', () => {
		const notes =
			'Repository: d:\\work\\app (a viewer with several hosts: web, CLI).\n\n- options: `orders.aui.json`\n';
		expect(parseResponse(notes)).toEqual(asText(notes));
	});
	it('a lone word is text', () => {
		expect(parseResponse('hello')).toEqual(asText('hello'));
	});
	it('named as JSON, it is JSON’s error', () => {
		expect(() => parseResponse('name: web\n', 'orders.json')).toThrow(/JSON/);
	});
});

describe('isPlainJson', () => {
	it('only where the value is its text read as bare JSON', () => {
		expect(isPlainJson(parseResponse('[{"a": 1}]'))).toBe(true);
		expect(isPlainJson(parseResponse(")]}'\n[1]"))).toBe(false);
		expect(isPlainJson(parseResponse('{"a": 1}\n{"a": 2}'))).toBe(false);
		expect(isPlainJson(parseResponse('a: 1\nb: 2'))).toBe(false);
		expect(isPlainJson(parseResponse('a,b\n1,2'))).toBe(false);
	});
});

describe('a file whose name doesn’t say it holds data', () => {
	it('is its text, not an error, when it isn’t plainly data', () => {
		const note =
			'Torrent downloaded from prostylex - https://prostylex.org/\r\n';
		expect(parseResponse(note, 'Torrent_downloaded.txt')).toEqual({
			value: note,
			comments: { $: { format: 'text' } }
		});
		// A colon makes no field of it, as YAML would.
		expect(
			parseResponse('Note: rip from the original CD', 'info.nfo').value
		).toBe('Note: rip from the original CD');
		expect(parseResponse('MIT License\n\nCopyright…', 'LICENSE').value).toBe(
			'MIT License\n\nCopyright…'
		);
	});

	it('is data when it plainly is: JSON, CSV', () => {
		expect(parseResponse('{"a": 1}', 'export.txt').value).toEqual({ a: 1 });
		expect(parseResponse('a,b\n1,2\n3,4', 'table.txt').csv).toBe(',');
	});

	it('keeps its mistakes shown under a data name, or a captured response’s', () => {
		expect(() => parseResponse('Torrent downloaded', 'orders.json')).toThrow();
		// Named from its URL, no extension: JSON cut short is still a mistake to show.
		expect(() => parseResponse('{"orders": [1, 2', 'orders')).toThrow();
	});
});

describe('a code file', () => {
	it('is its text, by its name, not read as data', () => {
		const js = 'const a = { b: 1 };\nexport default a;\n';
		expect(parseResponse(js, 'app.js').value).toBe(js);
		expect(parseResponse('name: x', 'build.sh').value).toBe('name: x');
		// The same text under a data name is data.
		expect(parseResponse('name: x', 'config.yaml').value).toEqual({
			name: 'x'
		});
	});
});
