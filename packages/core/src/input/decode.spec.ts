import {
	afterAll,
	beforeAll,
	describe,
	expect,
	it,
	onTestFinished,
	vi
} from 'vitest';
import { readAs, readFile, readFiles, sampleLine } from './decode';
import { decodeBytes } from './text-in';
import { t } from '../i18n/language.svelte';
import { install, uninstall } from '../plugins';
import { UnreadableFile } from './unreadable';

/** Encodes text in a single-byte encoding, from that encoding's own decoding table. */
function encode(text: string, encoding: string): Uint8Array {
	const table = new TextDecoder(encoding).decode(
		Uint8Array.from({ length: 256 }, (_, i) => i)
	);
	return Uint8Array.from([...text], (c) => {
		const b = table.indexOf(c);
		if (b < 0) throw new Error(`${c} not in ${encoding}`);
		return b;
	});
}

const CSV = [
	'datum;protistrana;částka;poznámka',
	'2026-09-01;Žluťoučký kůň s.r.o.;-1250,00;nájem kanceláře',
	'2026-09-03;Městská knihovna;-120,50;členský příspěvek',
	'2026-09-12;Řeznictví U Dvořáků;-89,90;oběd pro tým'
].join('\n');

describe('decodeBytes', () => {
	it('reads valid UTF-8 as UTF-8, sure of it', () => {
		const d = decodeBytes(new TextEncoder().encode(CSV));
		expect([d.text, d.encoding, d.by]).toEqual([CSV, 'utf-8', 'utf-8']);
	});

	it('goes by a byte-order mark', () => {
		const d = decodeBytes(Uint8Array.from([0xff, 0xfe, 0x41, 0, 0x42, 0]));
		expect([d.text, d.encoding, d.by]).toEqual(['AB', 'utf-16le', 'bom']);
	});

	const cp1250 = encode(CSV, 'windows-1250');
	const guessed = decodeBytes(cp1250);

	it('guesses a Czech export in Windows-1250, with the other candidates', () => {
		const d = guessed;
		expect([d.text, d.encoding, d.by]).toEqual([CSV, 'windows-1250', 'guess']);
		expect(d.candidates!.length).toBeGreaterThan(1);
	});

	it('reads again as the encoding picked, keeping the candidates', () => {
		const f = {
			name: 'a.csv',
			bytes: cp1250,
			decoded: guessed
		};
		const again = readAs(f, 'iso-8859-2');
		expect(again.decoded.by).toBe('chosen');
		expect(again.decoded.candidates).toEqual(f.decoded.candidates);
		// Latin-2 places š, ť and ž elsewhere than Windows-1250.
		expect(again.decoded.text).not.toBe(CSV);
	});

	// Holds "姓名,金额\n张三,100\n" in GBK: short enough that the detector can't separate the scripts.
	const GBK_SAMPLE = Uint8Array.from([
		0xd0, 0xd5, 0xc3, 0xfb, 0x2c, 0xbd, 0xf0, 0xb6, 0xee, 0x0a, 0xd5, 0xc5,
		0xc8, 0xfd, 0x2c, 0x31, 0x30, 0x30, 0x0a
	]);

	/** Lists the encodings the detector rates as sure as its best. */
	const tiedAtTop = (bytes: Uint8Array) => {
		const { candidates } = decodeBytes(bytes);
		return candidates!
			.filter((c) => c.confidence === candidates![0].confidence)
			.map((c) => c.encoding);
	};

	it('breaks an encoding tie by the reader’s Chinese script', () => {
		const plain = decodeBytes(GBK_SAMPLE);
		const tied = tiedAtTop(GBK_SAMPLE);
		expect(tied).toContain('big5');
		expect(tied.some((e) => e === 'gbk' || e === 'gb18030')).toBe(true);

		expect(['gbk', 'gb18030']).toContain(
			decodeBytes(GBK_SAMPLE, 'zh-CN').encoding
		);
		expect(['gbk', 'gb18030']).toContain(
			decodeBytes(GBK_SAMPLE, 'zh-Hans').encoding
		);
		expect(decodeBytes(GBK_SAMPLE, 'zh-TW').encoding).toBe('big5');
		expect(decodeBytes(GBK_SAMPLE, 'zh-Hant-TW').encoding).toBe('big5');
		expect(decodeBytes(GBK_SAMPLE, 'en-US').encoding).toBe(plain.encoding);
	});

	// Holds "日本語\n" in EUC-JP: Big5, EUC-JP, EUC-KR and GB18030 all fit equally.
	const EUC_JP_SAMPLE = Uint8Array.from([
		0xc6, 0xfc, 0xcb, 0xdc, 0xb8, 0xec, 0x0a
	]);

	it('breaks an encoding tie by the reader’s Japanese or Korean files', () => {
		const plain = decodeBytes(EUC_JP_SAMPLE);
		expect(tiedAtTop(EUC_JP_SAMPLE)).toEqual(
			expect.arrayContaining(['big5', 'euc-jp', 'euc-kr'])
		);

		expect(decodeBytes(EUC_JP_SAMPLE, 'ja').encoding).toBe('euc-jp');
		expect(decodeBytes(EUC_JP_SAMPLE, 'ja-JP').encoding).toBe('euc-jp');
		expect(decodeBytes(EUC_JP_SAMPLE, 'ko-KR').encoding).toBe('euc-kr');
		expect(decodeBytes(EUC_JP_SAMPLE, 'en-US').encoding).toBe(plain.encoding);
	});

	it('leaves a tie alone when the locale’s own encoding already leads it', () => {
		// "日本語\n" in Shift_JIS, tied with Big5 and GB18030, Shift_JIS first.
		const sjis = Uint8Array.from([0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea, 0x0a]);
		const plain = decodeBytes(sjis);
		expect(plain.encoding).toBe('shift_jis');
		expect(decodeBytes(sjis, 'ja').candidates).toEqual(plain.candidates);
	});

	it('never moves a candidate the detector is sure of', () => {
		expect(decodeBytes(encode(CSV, 'windows-1250'), 'zh-CN').encoding).toBe(
			'windows-1250'
		);
	});
});

describe('sampleLine', () => {
	it('is the line with the most beyond ASCII, cut short', () => {
		expect(sampleLine(CSV, 12)).toBe('2026-09-01;Ž…');
		expect(sampleLine('a;b\n1;2')).toBeUndefined();
	});
});

describe('readFile', () => {
	it('opens a container no reader takes as what it is, not its bytes as text', async () => {
		const ole = new Uint8Array([
			0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0
		]);
		const xls = await readFile(new File([ole], 'old.xls'));
		expect(xls.value).toMatchObject({
			file: 'old.xls',
			format: 'XLS',
			error: "XLS files aren't read here. Save it as XLSX or CSV to open it."
		});
		expect(xls.error).toBeDefined();
		const docx = await readFile(
			new File(
				[new TextEncoder().encode('PK\u0003\u0004word/document.xml')],
				'a.docx'
			)
		);
		expect(docx.value).toMatchObject({
			format: 'DOCX',
			error: "DOCX files aren't read here."
		});
	});
});

describe('readFiles', () => {
	it('skips a file the browser cannot read, with the reason, and reads the rest', async () => {
		const gone = new File(['{}'], 'gone.json');
		gone.arrayBuffer = () =>
			Promise.reject(
				new DOMException(
					'The requested file could not be read.',
					'NotReadableError'
				)
			);
		const { read, unreadable } = await readFiles([
			new File(['{"a":1}'], 'a.json'),
			gone
		]);
		expect(read.map((f) => [f.name, f.decoded.text])).toEqual([
			['a.json', '{"a":1}']
		]);
		expect(unreadable).toEqual([
			{ name: 'gone.json', error: 'The requested file could not be read.' }
		]);
	});
});

describe('an empty file of a kind read from its bytes', () => {
	it('opens as its name, size and type, saying it is empty, its reader never asked', async () => {
		const document = vi.fn();
		const type = {
			extensions: ['.blob'],
			mime: 'application/octet-stream',
			document
		};
		install({ name: 'blobs', files: [type] });
		onTestFinished(() => uninstall('blobs'));
		const read = await readFile(new File([], 'a.blob'));
		expect(JSON.parse(read.decoded.text)).toEqual({
			file: 'a.blob',
			fileSize: 0,
			format: 'BLOB',
			error: t('files.empty')
		});
		expect(read.error).toBe(t('files.empty'));
		expect(document).not.toHaveBeenCalled();
	});
});

describe('readFile: the bytes decide, the name proposes', () => {
	/** Builds one of two kinds a `.blob` may be, each knowing its own first byte, or one that reads only the ends. */
	const kind = (
		name: string,
		first: number,
		reads?: { head: number; tail: number }
	) => ({
		extensions: name === 'tail' ? ['.big'] : ['.blob'],
		mime: 'application/octet-stream',
		reads,
		sniff: (head: Uint8Array) => head[0] === first,
		document: (
			_name: string,
			bytes: Uint8Array,
			end?: { tail: Uint8Array; size: number }
		) => {
			return {
				kind: name,
				read: bytes.length,
				tail: end?.tail.length,
				size: end?.size
			};
		}
	});
	beforeAll(() =>
		install({
			name: 'kinds',
			files: [
				kind('red', 1),
				kind('blue', 2),
				kind('tail', 3, { head: 10, tail: 5 }),
				// Knows its own by a first byte of 0xff, as an MPEG audio frame starts.
				kind('frame', 0xff)
			]
		})
	);
	afterAll(() => uninstall('kinds'));

	it('picks, of the kinds its name claims, the one its first bytes are', async () => {
		expect(
			(await readFile(new File([Uint8Array.of(2, 0)], 'x.blob'))).value
		).toMatchObject({
			kind: 'blue'
		});
	});

	it('opens a file misnamed as what its bytes are, and says it was misnamed', async () => {
		const read = await readFile(new File([Uint8Array.of(1, 0)], 'notes.txt'));
		expect(read.value).toMatchObject({ kind: 'red' });
		expect(read.misnamed).toBe(true);
		const text = await readFile(new File(['plain words'], 'notes.txt'));
		expect(text.value).toBeUndefined();
		expect(text.misnamed).toBeUndefined();
	});

	it('keeps a file that starts with a byte-order mark as text, though a kind sniffs its first bytes as its own', async () => {
		// UTF-16 LE: FF FE, then the text.
		const utf16 = Uint8Array.from([
			0xff, 0xfe, 0x61, 0, 0x2c, 0, 0x62, 0, 0x0a, 0
		]);
		const read = await readFile(new File([utf16], 'prices.csv'));
		expect(read.value).toBeUndefined();
		expect(read.misnamed).toBeUndefined();
		expect(read.decoded.text).toBe('a,b\n');
	});

	it("reads a large file's start and end only, for a kind that asks so", async () => {
		const big = new Uint8Array(100).fill(9);
		big[0] = 3;
		expect((await readFile(new File([big], 'x.big'))).value).toEqual({
			kind: 'tail',
			read: 10,
			tail: 5,
			size: 100
		});
		const small = Uint8Array.of(3, 1, 2);
		expect((await readFile(new File([small], 'x.big'))).value).toMatchObject({
			read: 3
		});
	});
});

describe("readFile: a file its type can't read", () => {
	beforeAll(() =>
		install({
			name: 'broken',
			files: [
				{
					extensions: ['.wkb', '.wkbx'],
					mime: 'application/octet-stream',
					document: (_name: string, bytes: Uint8Array) => {
						if (bytes[0] === 1)
							throw new UnreadableFile(
								'It looks damaged.',
								'Invalid typed array length: 28'
							);
						throw new Error('End of central directory not found');
					}
				}
			]
		})
	);
	afterAll(() => uninstall('broken'));

	it("opens as its name, size, format and the parser's error", async () => {
		const read = await readFile(
			new File([Uint8Array.of(0, 1, 2)], 'budget.wkbx')
		);
		expect(read.error).toBe('End of central directory not found');
		expect(read.value).toEqual({
			file: 'budget.wkbx',
			fileSize: 3,
			format: 'WKBX',
			error: 'End of central directory not found'
		});
		expect(JSON.parse(read.decoded.text)).toEqual(read.value);
		// Its name shows as text, not as the video or song it names: that file just failed to read.
		expect(read.auiOptions).toEqual({ '$.file': { format: 'plain' } });
	});

	it("says a reason in the reader's words, the library's message kept as detail", async () => {
		const read = await readFile(new File([Uint8Array.of(1)], 'budget.wkb'));
		expect(read.value).toMatchObject({
			error: 'It looks damaged.',
			detail: 'Invalid typed array length: 28'
		});
	});

	it('is among the files read, not the skipped ones', async () => {
		const { read, unreadable } = await readFiles([
			new File([Uint8Array.of(0)], 'budget.wkb'),
			new File(['{"a":1}'], 'a.json')
		]);
		expect(read.map((f) => f.name)).toEqual(['budget.wkb', 'a.json']);
		expect(unreadable).toEqual([]);
	});

	it('is still skipped when the browser cannot read its bytes', async () => {
		const gone = new File([Uint8Array.of(0)], 'gone.wkb');
		gone.arrayBuffer = () =>
			Promise.reject(new DOMException('Gone.', 'NotReadableError'));
		const { read, unreadable } = await readFiles([gone]);
		expect(read).toEqual([]);
		expect(unreadable).toEqual([{ name: 'gone.wkb', error: 'Gone.' }]);
	});
});
