// Checks that nothing an export writes holds a value a mask hides: files that hold one, in every format a
// mask can reach and every way a document names a file, and a reader that unpacks all of what was written.
// Each host that exports runs its own export over these (masked-exports.spec.ts, in the app and the command
// line). A new kind of file, or a new way to carry one, gets its line here.
import { base64ToBytes } from '@arbitrary-ui/core/infer/formats/base64';
import { zip, type ZipFile } from '@arbitrary-ui/core/input/zip';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { docText } from './page';

/** Holds the value the masks hide, which no byte of an export may hold. */
export const SECRET = 'ann.secret@example.com';
const OPEN = 'Ann';

/** Holds a file that holds SECRET in a field `email`. */
interface Maskable {
	data: string | Uint8Array;
	/** Says it can be written back masked; any other stays behind. */
	carried: boolean;
	/** Says no reader finds SECRET in it, so nothing can know it where another file names it. */
	unread?: true;
}

/** Holds files that hold SECRET, by their names, one in each format a mask can reach. */
export const maskable = async (): Promise<Record<string, Maskable>> => ({
	'people.csv': {
		data: `name,email\n${OPEN},${SECRET}\nBob,bob@example.com\n`,
		carried: true
	},
	'people.tsv': {
		data: `name\temail\n${OPEN}\t${SECRET}\nBob\tbob@example.com\n`,
		carried: true
	},
	// Several lines above the table: the rows can't be written back alone.
	'details.csv': {
		data: `Report:;People\nMade by:;${OPEN}\n\nname;email;age;city\n${OPEN};${SECRET};5;Brno\nBob;b@example.com;6;Brno\nCid;c@example.com;7;Brno\n`,
		carried: false
	},
	'people.json': {
		data: `[{ "name": "${OPEN}", "email": "${SECRET}" }]`,
		carried: true
	},
	'people.jsonc': {
		data: `{\n\t// was ${SECRET}\n\t"people": [{ "email": "${SECRET}" }]\n}\n`,
		carried: true
	},
	'twice.json': {
		data: `{ "email": "${SECRET}", "email": "" }`,
		carried: true,
		unread: true
	},
	// Opened by the app as the objects they hold: a text of JSON, base64, a token's payload.
	'encoded.json': {
		data: json({
			text: json({ email: SECRET }),
			base64: btoa(json({ user: { email: SECRET } })),
			token: [{ alg: 'HS256' }, { email: SECRET }, { a: 1 }]
				.map((part) => btoa(json(part)).replaceAll('=', ''))
				.join('.')
		}),
		carried: true
	},
	'people.yaml': {
		data: `# was ${SECRET}\npeople:\n  - name: ${OPEN}\n    email: ${SECRET}\n`,
		carried: true
	},
	'people.ndjson': {
		data: `{"name":"${OPEN}","email":"${SECRET}"}\n{"name":"Bob","email":"b@example.com"}\n`,
		carried: true
	},
	'people.toml': { data: `email = "${SECRET}"\n`, carried: false },
	'people.xml': {
		data: `<people><person><email>${SECRET}</email></person></people>`,
		carried: false
	},
	'people.log': {
		data: `time=2026-12-01T10:00:00Z level=info email=${SECRET} msg=in\ntime=2026-12-01T10:00:01Z level=info email=b@example.com msg=out\n`,
		carried: false
	},
	'people.md': {
		data: `---\nemail: ${SECRET}\n---\n\n| name | email |\n| - | - |\n| ${OPEN} | ${SECRET} |\n\n\`\`\`json\n{ "email": "${SECRET}" }\n\`\`\`\n`,
		carried: true
	},
	'people.xlsx': { data: await workbook(), carried: false },
	// Its footer holds each column's lowest and highest value, which the app shows above the rows.
	'people.parquet': {
		data: new Uint8Array(
			parquetWriteBuffer({
				columnData: [
					{ name: 'name', data: [OPEN, 'Bob'], type: 'STRING' },
					{ name: 'email', data: [SECRET, 'bob@example.com'], type: 'STRING' }
				]
			})
		),
		carried: false
	},
	'broken.json': {
		data: `{ "email": "${SECRET}", `,
		carried: false,
		unread: true
	}
});

/** Builds a workbook of one sheet: a name and an email. */
const workbook = () => {
	const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
	const rel =
		'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
	const cell = (at: string, text: string) =>
		`<c r="${at}" t="inlineStr"><is><t>${text}</t></is></c>`;
	return zip([
		{
			name: '[Content_Types].xml',
			data: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
		},
		{
			name: '_rels/.rels',
			data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
		},
		{
			name: 'xl/workbook.xml',
			data: `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="People" sheetId="1" r:id="r1"/></sheets></workbook>`
		},
		{
			name: 'xl/_rels/workbook.xml.rels',
			data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
		},
		{
			name: 'xl/worksheets/sheet1.xml',
			data: `<worksheet xmlns="${main}"><sheetData><row r="1">${cell('A1', 'name')}${cell('B1', 'email')}</row><row r="2">${cell('A2', OPEN)}${cell('B2', SECRET)}</row></sheetData></worksheet>`
		}
	]);
};

const MASK = { mask: 'email' };
/** Holds options that name the hidden value: its color, an item's note, a description. */
const naming = {
	$: { notes: { [SECRET]: 'Left' }, heading: `People of ${SECRET}` },
	name: { description: `Not ${SECRET}` }
};
const json = (value: unknown) => JSON.stringify(value);

/** Lists where a mask on the file `name` can be set, as the files beside it, its document's own aui file among them. */
export const maskedBy: Record<
	string,
	(name: string) => { file: string; options: object }
> = {
	'its own aui file': (name) => ({
		file: `data/${stem(name)}.aui.json`,
		options: {
			...naming,
			email: { ...MASK, values: { [SECRET]: 'The boss' } }
		}
	}),
	'its folder’s aui.json': () => ({
		file: 'data/aui.json',
		options: { ...naming, email: MASK }
	}),
	'an entry of its folder’s aui.json': (name) => ({
		file: 'data/aui.json',
		options: { files: [{ match: name, ...naming, email: MASK }] }
	}),
	'the document’s aui file': () => ({
		file: 'report.aui.json',
		options: { ...naming, email: MASK }
	})
};

/** Lists the ways a document names a file: each gives the documents, the first the one exported. */
export const namedBy: Record<string, (name: string) => Record<string, string>> =
	{
		'a link': (name) => ({ 'report.md': `See [them](data/${name}).\n` }),
		'an embed': (name) => ({ 'report.md': `[Them](data/${name} "embed")\n` }),
		'a link in a file it links': (name) => ({
			'report.md': 'See [more](notes.md).\n',
			'notes.md': `See [them](data/${name}).\n`
		}),
		'an embed in a file it embeds': (name) => ({
			'report.md': '[More](notes.md "embed")\n',
			'notes.md': `[Them](data/${name} "embed")\n`
		}),
		'a path in data': (name) => ({
			'report.json': json([{ file: `data/${name}` }])
		})
	};

/** Holds what lies beside the file `name` and names the hidden value in its own words. */
export const besideIt = (name: string): Record<string, string> => ({
	[`data/${stem(name)}.schema.json`]: json({
		type: 'array',
		items: {
			properties: {
				email: { type: 'string', examples: [SECRET], default: SECRET },
				name: { description: `Not ${SECRET}` }
			}
		}
	}),
	[`data/${stem(name)}.css`]: `/* ${SECRET} */ td { color: red }\n`
});

/** Holds the files of one case: the documents that name `name`, and the file, masked by its own aui file. */
export const namedAndMasked = (
	naming: (name: string) => Record<string, string>,
	name: string,
	{ data, unread }: Maskable
): Record<string, string | Uint8Array> => ({
	...naming(name),
	[`data/${name}`]: data,
	...(!unread && besideIt(name)),
	[`data/${stem(name)}.aui.json`]: json(
		unread
			? { email: { mask: 'email' } }
			: maskedBy['its own aui file'](name).options
	)
});

const stem = (name: string) => name.slice(0, name.lastIndexOf('.'));

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const unpacked = async (bytes: Uint8Array, by: 'gzip' | 'deflate-raw') =>
	new Uint8Array(
		await new Response(
			new Blob([bytes as Uint8Array<ArrayBuffer>])
				.stream()
				.pipeThrough(new DecompressionStream(by))
		).arrayBuffer()
	);

/** Lists the files of a zip, each unpacked by its own header. */
export async function filesIn(zipped: Uint8Array): Promise<Uint8Array[]> {
	const v = new DataView(zipped.buffer, zipped.byteOffset, zipped.length);
	const out: Uint8Array[] = [];
	for (let at = 0; v.getUint32(at, true) === 0x04034b50;) {
		const from =
			at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
		const end = from + v.getUint32(at + 18, true);
		const data = zipped.subarray(from, end);
		out.push(
			v.getUint16(at + 8, true) ? await unpacked(data, 'deflate-raw') : data
		);
		at = end;
	}
	return out;
}

/** Lists every text in `bytes`, unpacked to any depth: a zip's files, gzip, base64 inside text. */
async function textsIn(bytes: Uint8Array, depth = 0): Promise<string[]> {
	const text = decoder.decode(bytes);
	if (depth > 4) return [text];
	const inside: Uint8Array[] = [];
	if (bytes[0] === 0x1f && bytes[1] === 0x8b)
		inside.push(await unpacked(bytes, 'gzip').catch(() => new Uint8Array()));
	else if (text.startsWith('PK\u0003\u0004'))
		inside.push(...(await filesIn(bytes)));
	else
		for (const [packed] of text.matchAll(/[A-Za-z0-9+/=]{16,}/g))
			try {
				inside.push(base64ToBytes(packed));
			} catch {
				// Reads like base64 and isn't.
			}
	const deeper = await Promise.all(inside.map((b) => textsIn(b, depth + 1)));
	return [text, ...deeper.flat()];
}

/** Lists every text an exported page holds: as written, and each script unpacked as the page does it. */
export async function textsOfPage(html: string): Promise<string[]> {
	const scripts = [
		...html.matchAll(/<script type="([^"]+)"[^>]*>([\s\S]*?)<\/script/g)
	].map(([, type, textContent]) =>
		docText({ textContent, getAttribute: () => type })
	);
	return [
		...(await textsIn(encoder.encode(html))),
		...(await Promise.all(scripts))
	];
}

/** Lists every text the files of a zip hold, their names among them. */
export const textsOfFiles = async (
	files: readonly ZipFile[]
): Promise<string[]> => [
	...files.map((f) => f.name),
	...(
		await Promise.all(
			files.map(({ data }) =>
				textsIn(typeof data === 'string' ? encoder.encode(data) : data)
			)
		)
	).flat()
];

/** Lists the texts that hold the hidden value, or its first part, with what is around it. */
export const leaks = (texts: readonly string[]): string[] =>
	texts.flatMap((t) => t.match(/.{0,40}ann\.secret.{0,40}/g) ?? []);

/** Lists where a mask on the whole of the file `name` can be set, as the files beside it. */
export const wholeMaskedBy: Record<
	string,
	(name: string) => { file: string; options: object }
> = {
	'its own aui file': (name) => ({
		file: `data/${stem(name)}.aui.json`,
		options: { $: { ...naming.$, mask: 'ends' }, name: naming.name }
	}),
	'its folder’s aui.json': () => ({
		file: 'data/aui.json',
		options: { $: { mask: 'redact' } }
	}),
	'an entry of its folder’s aui.json': (name) => ({
		file: 'data/aui.json',
		options: { files: [{ match: name, $: { mask: 'redact' } }] }
	}),
	'the document’s aui file, on the whole document': () => ({
		file: 'report.aui.json',
		options: { $: { mask: 'redact' } }
	}),
	'the document’s aui file, on every block': () => ({
		file: 'report.aui.json',
		options: { '$.blocks[*]': { mask: 'redact' } }
	})
};
