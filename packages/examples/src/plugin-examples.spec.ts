import { describe, expect, it } from 'vitest';
import { examplesFrom } from '@arbitrary-ui/core/examples';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { exampleGroups, examples, loadExample } from './index';

describe("a plugin's examples", () => {
	const decks = examplesFrom(
		{ data: { './decks/quarterly.json': async () => '{"deck":"Q3"}' } },
		{ after: { decks: 'comparisons' } }
	);

	it('are listed with the app’s when a host passes them, in their category’s place', async () => {
		const groups = exampleGroups(decks).map((g) => g.name);
		expect(groups.indexOf('Decks')).toBe(groups.indexOf('Comparisons') + 1);
		const e = examples(decks).find((x) => x.id === 'quarterly')!;
		expect(e.name).toBe('Quarterly');
		expect((await loadExample(e)).text).toBe('{"deck":"Q3"}');
	});
	it("read from their bytes by the plugin's file type, show as its document's JSON", async () => {
		install({
			name: 'tallies',
			files: [
				{
					extensions: ['.tally'],
					mime: 'application/octet-stream',
					document: (_name, bytes) => ({ marks: bytes.length })
				}
			]
		});
		const [e] = examplesFrom({
			data: {},
			opened: {
				'./tallies/three-marks.tally': async () =>
					'data:application/octet-stream;base64,AQID'
			}
		});
		expect(e).toMatchObject({
			id: 'three-marks',
			name: 'Three marks',
			category: 'tallies',
			file: 'three-marks.tally'
		});
		expect(JSON.parse((await loadExample(e)).text)).toEqual({ marks: 3 });
		// Its own file lies beside its document, which may name it (a picture's).
		expect(Object.keys(e.beside!)).toEqual(['three-marks.tally']);
		uninstall('tallies');
	});
	it('a folder of files read from their bytes opens them together, each also beside the document', async () => {
		install({
			name: 'tallies',
			files: [
				{
					extensions: ['.tally'],
					mime: 'application/octet-stream',
					document: (_name, bytes) => ({ marks: bytes.length })
				}
			]
		});
		const [e] = examplesFrom({
			data: {},
			openedFolders: {
				'./tallies/two-days/monday.tally': async () =>
					'data:application/octet-stream;base64,AQID',
				'./tallies/two-days/tuesday.tally': async () =>
					'data:application/octet-stream;base64,AQ=='
			}
		});
		expect(e).toMatchObject({ id: 'two-days', category: 'tallies' });
		expect(Object.keys(e.beside!)).toEqual(['monday.tally', 'tuesday.tally']);
		const loaded = await loadExample(e);
		expect(loaded.files?.map((f) => f.name)).toEqual([
			'monday.tally',
			'tuesday.tally'
		]);
		expect(JSON.parse(loaded.text)).toEqual({
			monday: { marks: 3 },
			tuesday: { marks: 1 }
		});
		uninstall('tallies');
	});
	it('are not listed otherwise', () => {
		expect(exampleGroups().map((g) => g.name)).not.toContain('Decks');
	});
});
