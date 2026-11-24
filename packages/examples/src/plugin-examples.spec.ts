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
		uninstall('tallies');
	});
	it('are not listed otherwise', () => {
		expect(exampleGroups().map((g) => g.name)).not.toContain('Decks');
	});
});
