// A file that sets off each kind of warning a file can have, for the specs that hold an exported page to
// saying all of them. The type holds a new kind to a file of its own here.
import { base64ToBytes } from '@arbitrary-ui/core/infer/formats/base64';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import {
	buildXlsx,
	textCell
} from '@arbitrary-ui/spreadsheets/infer/xlsx-build';
import type { FileWarning } from '@arbitrary-ui/core/input/file-warnings';
import {
	DOC_ID,
	docText,
	type ExportedDoc
} from '@arbitrary-ui/viewer/export/page';

/** Gives each character's code as a byte. */
const bytes = (latin1: string) =>
	Uint8Array.from(latin1, (c) => c.charCodeAt(0));

export const WARNING_SAMPLES: Record<
	FileWarning['kind'],
	[name: string, data: string | Uint8Array<ArrayBuffer>]
> = {
	'stray-quotes': ['stray.csv', 'a,b\n"x"y,1\nz,2\n'],
	'unclosed-quote': ['unclosed.csv', 'a,b,c\n1,"left open,3'],
	'csv-as-cells': ['cells.csv', 'id,name\n1,a\n2,b,x,y\n3,c,x,y\n4,d,x,y\n'],
	'long-rows': [
		'long.csv',
		'order,customer,total\n1001,Ann,250\n1002,Bob,90\n1003,Cid,120,refunded\n1004,Dee,310\n'
	],
	'other-separators': [
		'switched.csv',
		'id,name,amount\n1,Ann,250\n2,Bob,90\n3;Cid;120\n'
	],
	'no-header': ['bare.csv', '1,2,3\n4,5,6\n7,8,9\n'],
	'repeated-headers': [
		'joined.csv',
		'id,amount\n1,10\n2,20\nid,amount\n3,30\n4,40\n'
	],
	'repeated-key': ['twice.json', '{ "a": 1, "a": 2 }'],
	'cut-lines': [
		'cut.ndjson',
		'{"id":1,"pay":100}\n{"id":2,"pay":\n{"id":3,"pay":300}\n{"id":4,"pay":400}\n'
	],
	unread: ['weights.csv', 'name;weight\nA;1.420\nB;2.305\n'],
	token: ['access.jwt', madeUpToken({ sub: 'ann', exp: 1_700_003_600 })],
	// Windows-1250: no UTF-8.
	'guessed-encoding': [
		'towns.csv',
		bytes('town;note\nP\xf8\xedbram;\x8elu\x9dou\xe8k\xfd k\xf9\xf2\n')
	],
	schema: [
		'named.json',
		'{ "$schema": "https://example.com/orders.json", "total": 5 }'
	],
	'not-shown': [
		'sales.xlsx',
		buildXlsx([
			{
				name: 'Sales',
				rows: `<row r="1">${textCell('A1', 'Region')}</row><row r="2">${textCell('A2', 'North')}</row>`
			},
			{ name: 'By month', rows: '', kind: 'chartsheet' }
		])
	],
	'no-results': [
		'orders.xlsx',
		buildXlsx([
			{
				name: 'Orders',
				rows: `<row r="1">${textCell('A1', 'Total')}</row><row r="2"><c r="A2"><f>2*3</f><v></v></c></row>`
			}
		])
	],
	// A PNG named as a table.
	misnamed: [
		'photo.csv',
		base64ToBytes(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
		)
	]
};

/** Holds a workbook that lists more of what isn't shown than its notice does at once: six charts of a sheet each, and what lies on one. */
export const manyNotShown = () =>
	buildXlsx([
		{
			name: 'Sales',
			rows: `<row r="1">${textCell('A1', 'Region')}</row><row r="2" hidden="1">${textCell('A2', 'North')}</row>`,
			hiddenRows: [2],
			comments: 2
		},
		...Array.from({ length: 6 }, (_, i) => ({
			name: `Chart ${i + 1}`,
			rows: '',
			kind: 'chartsheet' as const
		}))
	]);

/** Reads the document an exported page carries. */
export async function pageDoc(html: string): Promise<ExportedDoc> {
	const open = new RegExp(`<script type="([^"]+)" id="${DOC_ID}">`).exec(html)!;
	const start = open.index + open[0].length;
	return parseJson(
		await docText({
			textContent: html.slice(start, html.indexOf('</script', start)),
			getAttribute: () => open[1]
		})
	) as ExportedDoc;
}

/** Lists the kinds of warning an exported page says, a key marked as written twice among them. */
export const kindsSaid = ({
	warnings = [],
	token,
	duplicates = []
}: ExportedDoc) => [
	...warnings.map((w) => w.kind),
	...(token ? (['token'] as const) : []),
	...duplicates.map((): FileWarning['kind'] => 'repeated-key')
];
