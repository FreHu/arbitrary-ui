// A file whose locale is stated counts the same wherever it is counted: what the note says is left out is left out.
import { describe, expect, it } from 'vitest';
import { exportHtml } from '@arbitrary-ui/viewer/export/page-testing';
import { readShown } from '@arbitrary-ui/viewer/document/read';
import { documentReport, formulaTrialOf } from '@arbitrary-ui/viewer/report';
import { cellReading, EACH, parseAui } from '@arbitrary-ui/core/infer/aui';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { optionsAt } from '@arbitrary-ui/viewer/render/context';
import { withComments } from '@arbitrary-ui/core/input/sidecar-options';
import { pageDoc } from '@arbitrary-ui/shipped/warning-samples-testing';
import { exportWithEmbeds } from './embedded-files';
import type { ExportOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { reportFiles } from './report-files';

const folder = new TempFolder();
const o = options<ExportOptions>;

const AUI = '{"$":{"sourceLocale":"de-DE"},"p":{"aggregate":"sum"}}';
const ODD = 'k;p\na;1.420,50\nb;9,50\nc;7.5\n';
/** Holds what every host is to say of ODD: the right total, and that one value is out of it. */
const RIGHT = [
	{
		column: 'p',
		label: 'P',
		aggregate: 'sum',
		value: 1430,
		text: '1,430',
		leftOut: 1
	}
];

/** Gives the totals of the first table of a document as an exported page or a command holds it. */
const totalsOf = ({
	value,
	auiOptions = {},
	schemaOptions,
	path
}: {
	value: unknown;
	auiOptions?: Parameters<typeof documentReport>[1];
	schemaOptions?: Parameters<typeof documentReport>[3];
	path?: Parameters<typeof documentReport>[4];
}) =>
	documentReport(value, auiOptions, { locale: 'en' }, schemaOptions, path)
		.tables[0].totals;

describe('a value the file’s locale doesn’t read', () => {
	it('is out of the total in the app', () => {
		const { auiOptions } = parseAui(AUI);
		const read = readShown(ODD, 'odd.csv', cellReading(auiOptions));
		expect(
			totalsOf({
				value: read.value,
				auiOptions,
				schemaOptions: withComments(read.comments, undefined)
			})
		).toEqual(RIGHT);
	});

	it('is out of the total of the report and of the exported page', async () => {
		const path = folder.write({ 'odd.csv': ODD, 'odd.aui.json': AUI });
		const { doc, hidden } = await exportWithEmbeds(path, o());
		expect(totalsOf(doc)).toEqual(RIGHT);
		const page = await pageDoc(
			await exportHtml({ js: '', css: '' }, doc, { hidden })
		);
		expect(totalsOf(page)).toEqual(RIGHT);
	});

	it('is out of the total embedded in markdown', async () => {
		const path = folder.write({
			'a.md': '[Odd](odd.csv "embed")\n',
			'odd.csv': ODD,
			'odd.aui.json': AUI
		});
		const { doc } = await exportWithEmbeds(path, o());
		expect(totalsOf(doc)).toEqual(RIGHT);
	});

	it.each([
		['its own locale', AUI],
		['another', '{"$":{"sourceLocale":"en-US"},"p":{"aggregate":"sum"}}'],
		['none', '{"p":{"aggregate":"sum"}}']
	])('is out of the total compared with a file of %s', async (_, other) => {
		const paths = folder.writeAll({
			'old.csv': ODD,
			'new.csv': 'k;p\na;1\nb;2\nc;3\n'
		});
		folder.write({ 'old.aui.json': AUI, 'new.aui.json': other });
		const { report } = await reportFiles(
			paths,
			{ sidecars: true, language: 'en' },
			{ locale: 'en' }
		);
		const old = report.tables.find((t) => t.path === '$.old');
		expect(old?.totals).toEqual(RIGHT);
		const now = report.tables.find((t) => t.path === '$.new');
		expect(now?.totals[0].value).toBe(6);
	});

	it('is named in a section of names and values too', async () => {
		const path = folder.write({
			's.csv':
				'[Sums]\nnet,"1.420,50"\ntax,7.5\n[Rows]\nk,p\na,"9,50"\nb,"1,25"\n',
			's.aui.json': '{"$":{"sourceLocale":"de-DE"}}'
		});
		const { doc } = await exportWithEmbeds(path, o());
		expect(doc.value).toMatchObject({ Sums: { net: 1420.5, tax: '7.5' } });
		expect(doc.schemaOptions?.['$.Sums.tax']).toEqual({ unread: true });
	});

	it('is refused by a formula', async () => {
		const path = folder.write({ 'odd.csv': ODD, 'odd.aui.json': AUI });
		const { doc } = await exportWithEmbeds(path, o());
		const [trial] = formulaTrialOf(
			'p * 2',
			doc.value,
			doc.auiOptions,
			{},
			doc.schemaOptions,
			doc.path,
			{ every: true }
		);
		expect(trial).toMatchObject({
			values: [{ value: 2841 }, { value: 19 }, { value: null }],
			failed: 1
		});
	});

	it('leaves the decimals of a first guess behind', async () => {
		const path = folder.write({
			'w.csv': 'k,p\na,1.420\nb,2.305\nc,3.100\n',
			'w.aui.json': AUI
		});
		const { doc } = await exportWithEmbeds(path, o());
		expect(totalsOf(doc)[0].text).toBe('6,825');
	});
});

it('a filter and a name for “ja” hold in the report and the exported page', async () => {
	const path = folder.write({
		'yes.csv': 'k;ok;p\na;ja;1\nb;nein;2\n',
		'yes.aui.json':
			'{"$":{"sourceLocale":"de-DE"},"ok":{"filter":["ja"],"values":{"ja":"Bezahlt"}},"p":{"aggregate":"sum"}}'
	});
	const { doc, hidden } = await exportWithEmbeds(path, o());
	const page = await pageDoc(
		await exportHtml({ js: '', css: '' }, doc, { hidden })
	);
	for (const d of [doc, page]) expect(totalsOf(d)[0].value).toBe(1);
	expect(
		formatValue(
			'ok',
			true,
			{},
			{},
			optionsAt({ ...doc, auiOptions: doc.auiOptions ?? {} }, [EACH, 'ok'])
		).text
	).toBe('Bezahlt');
});
