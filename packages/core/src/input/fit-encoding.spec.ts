import { describe, expect, it } from 'vitest';
import { decodeAs } from './text-in';
import { encodeAs } from './encode';
import {
	asUtf8,
	encodeEdit,
	encodeForSave,
	escapeUnfit,
	saveFormat,
	type EscapeFormat
} from './fit-encoding';
import { parseResponse } from '../infer/wire';

const cp1252 = 'windows-1252';
const escaped = (text: string, format: EscapeFormat | undefined) =>
	escapeUnfit(text, cp1252, format);

describe('escapeUnfit', () => {
	it('leaves text the encoding holds as it is', () => {
		expect(escaped('{"a":"é €"}', 'json')).toEqual({
			text: '{"a":"é €"}',
			written: []
		});
		expect(escapeUnfit('ř 😀', 'utf-8', undefined).text).toBe('ř 😀');
		expect(escapeUnfit('ř 😀', 'utf-16le', undefined).text).toBe('ř 😀');
	});

	it.each<[string, EscapeFormat, string, string, string]>([
		[
			'JSON',
			'json',
			'{"ř":"a \\" ř 😀"}',
			'{"\\u0159":"a \\" \\u0159 \\ud83d\\ude00"}',
			'x.json'
		],
		[
			'JSONC',
			'json',
			'// é\n{"a":"// ř"}',
			'// é\n{"a":"// \\u0159"}',
			'x.jsonc'
		],
		[
			'YAML',
			'yaml',
			'a: "ř 😀"\nb: é\n',
			'a: "\\u0159 \\U0001f600"\nb: é\n',
			'x.yaml'
		],
		[
			'TOML',
			'toml',
			'a = "ř"\nb = """\n"q" 😀"""\n',
			'a = "\\u0159"\nb = """\n"q" \\U0001f600"""\n',
			'x.toml'
		],
		[
			'XML',
			'xml',
			'<a b="ř">ř &amp; 😀</a>',
			'<a b="&#x159;">&#x159; &amp; &#x1f600;</a>',
			'x.xml'
		]
	])(
		'writes %s its own way, which reads back as the same data',
		(_, format, text, out, name) => {
			const fit = escaped(text, format);
			expect(fit.text).toBe(out);
			expect(parseResponse(out, name).value).toEqual(
				parseResponse(text, name).value
			);
			expect(
				encodeAs(out, { encoding: cp1252, by: 'chosen' }).bytes
			).toBeDefined();
		}
	);

	it('says each character written another way, once', () => {
		expect(escaped('["ř","ř","č"]', 'json').written).toEqual([
			{ char: 'ř', as: '\\u0159' },
			{ char: 'č', as: '\\u010d' }
		]);
	});

	it.each<[string, EscapeFormat | undefined, string]>([
		['a JSON comment', 'json', '// ř\n{"a":"ř"}'],
		['a YAML plain text', 'yaml', 'a: ř\n'],
		['a YAML plain text with quotes in it', 'yaml', 'a: b "ř"\n'],
		['a YAML single-quoted text', 'yaml', "a: 'ř'\n"],
		['a YAML block', 'yaml', 'a: |\n  "ř"\n'],
		['a YAML comment', 'yaml', 'a: "b" # "ř"\n'],
		['a TOML literal', 'toml', "a = 'ř'\n"],
		['a TOML comment', 'toml', 'a = 1 # "ř"\n'],
		['an XML comment', 'xml', '<a><!-- ř --></a>'],
		['an XML name', 'xml', '<ř/>'],
		['a CDATA section', 'xml', '<a><![CDATA[ř]]></a>'],
		['a script in HTML', 'html', '<script>"ř"</script>'],
		['CSV', undefined, 'a\nř\n']
	])('names the character in %s, which has no escape', (_, format, text) => {
		expect(escaped(text, format)).toEqual({
			missing: 'ř',
			at: text.indexOf('ř')
		});
	});

	it('looks only where the edit is, given that', () => {
		const text = '["ř","ř"]';
		expect(escapeUnfit(text, cp1252, 'json', { from: 6, to: 7 }).text).toBe(
			'["ř","\\u0159"]'
		);
	});
});

describe('encodeEdit', () => {
	const edit = (
		bytes: number[],
		encoding: string,
		change: (t: string) => string
	) => {
		const was = Uint8Array.from(bytes);
		const text = decodeAs(was, encoding);
		return [
			...encodeEdit(change(text), { text, encoding, by: 'chosen' }, was).bytes!
		];
	};

	it('keeps the bytes outside the edit, where two sequences read as one character', () => {
		// 0xED40 (NEC's row) and 0xFA5C (IBM's) are both 纊.
		expect(
			edit([0x61, 0xed, 0x40, 0x62, 0xfa, 0x5c], 'shift_jis', (t) =>
				t.replace('b', 'cc')
			)
		).toEqual([0x61, 0xed, 0x40, 0x63, 0x63, 0xfa, 0x5c]);
	});

	it('keeps bytes that read as nothing', () => {
		expect(
			edit([0x61, 0xff, 0x62, 0xc3, 0xa9], 'utf-8', (t) => t.replace('b', 'č'))
		).toEqual([0x61, 0xff, 0xc4, 0x8d, 0xc3, 0xa9]);
	});

	it('keeps a byte-order mark, and names what doesn’t fit', () => {
		const was = Uint8Array.from([0xff, 0xfe, 0x61, 0]);
		expect([
			...encodeEdit('ř', { text: 'a', encoding: 'utf-16le', by: 'bom' }, was)
				.bytes!
		]).toEqual([0xff, 0xfe, 0x59, 0x01]);
		expect(
			encodeEdit(
				'ř',
				{ text: 'a', encoding: cp1252, by: 'guess' },
				Uint8Array.from([0x61])
			).missing
		).toBe('ř');
	});
});

describe('encodeForSave', () => {
	const file = (name: string, text: string, encoding = cp1252) => ({
		name,
		decoded: { text, encoding, by: 'guess' as const },
		bytes: encodeAs(text, { encoding, by: 'chosen' }).bytes!
	});

	it('keeps the encoding, a character it lacks escaped, and gives the text as it is on disk', () => {
		const saved = encodeForSave('{"a":"é ř"}', file('a.json', '{"a":"é"}'));
		expect(saved).toMatchObject({
			decoded: { text: '{"a":"é \\u0159"}', encoding: cp1252, by: 'guess' },
			written: [{ char: 'ř', as: '\\u0159' }]
		});
		expect(decodeAs(saved.bytes!, cp1252)).toBe('{"a":"é \\u0159"}');
	});

	it('writes nothing where there is no escape, until the reader chooses UTF-8', () => {
		const csv = file('a.csv', 'a,b\né,1\n');
		expect(encodeForSave('a,b\nř,1\n', csv)).toEqual({
			missing: 'ř',
			at: 4,
			encoding: cp1252
		});
		expect(encodeForSave('a,b\nř,1\n', csv, { utf8: true })).toMatchObject({
			decoded: { encoding: 'utf-8', by: 'bom' }
		});
	});

	it('knows the format by the file’s name, or as it reads', () => {
		for (const [name, text, format] of [
			['a.json', '{"a":1', 'json'],
			['a.ndjson', '{"a":1}\n{"a":2}\n', 'json'],
			['a.log', '2026-01-01 10:00:00 INFO started\n', undefined],
			['a.yaml', 'a: 1\n', 'yaml'],
			['a.toml', 'a = 1\n', 'toml'],
			['a.svg', '<svg/>', 'xml'],
			['a.html', '<p>a', 'html'],
			['a.tsv', 'a\tb\n1\t2\n', 'csv'],
			['a.md', '# "a"\n', undefined],
			['a.txt', 'a', undefined]
		] as const)
			expect(saveFormat(name, text), name).toBe(format);
	});
});

describe('asUtf8', () => {
	it('marks a CSV for Excel, nothing else', () => {
		expect(asUtf8('ř', 'csv')).toMatchObject({ text: 'ř', by: 'bom' });
		expect([...asUtf8('a', 'csv').bytes]).toEqual([0xef, 0xbb, 0xbf, 0x61]);
		expect([...asUtf8('a', undefined).bytes]).toEqual([0x61]);
	});

	it('says UTF-8 where the text states its encoding', () => {
		expect(
			asUtf8('<?xml version="1.0" encoding="windows-1252"?><a>ř</a>', 'xml')
				.text
		).toBe('<?xml version="1.0" encoding="UTF-8"?><a>ř</a>');
		expect(asUtf8('<meta charset="windows-1250">ř', 'html').text).toBe(
			'<meta charset="UTF-8">ř'
		);
	});
});
