import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applySchemaHint } from './apply-schema';
import { POWERSHELL, TempFolder } from './files-testing';

describe('applySchemaHint', () => {
	const folder = new TempFolder();
	const written = (hint: string | undefined) =>
		JSON.parse(hint!.split('\n')[1]);

	it('gives the aui.json to write, or the entry to add to the one there', () => {
		const paths = folder.writeAll({ 'o-1.csv': '', 'o-2.csv': '' });
		const schema = join(folder.dir, 'schemas', 'o.schema.json');
		const entry = { $: { match: 'o-*.csv', schema: 'schemas/o.schema.json' } };
		expect(written(applySchemaHint(schema, paths))).toEqual({
			$: { files: [entry] }
		});
		folder.write({ 'aui.json': '{}' });
		const hint = applySchemaHint(schema, paths);
		expect(hint).toContain('"files" list');
		expect(written(hint)).toEqual(entry);
		folder.write({ 'aui.json': JSON.stringify({ $: { files: [entry] } }) });
		expect(applySchemaHint(schema, paths)).toBeUndefined();
	});

	it.each(POWERSHELL)(
		'finds the entry in an aui.json saved as %s',
		(_, bytes) => {
			const paths = folder.writeAll({ 'o-1.csv': '', 'o-2.csv': '' });
			folder.write({
				'aui.json': bytes('{ "$": { "schema": "o.schema.json" } }')
			});
			const schema = join(folder.dir, 'o.schema.json');
			expect(applySchemaHint(schema, paths)).toBeUndefined();
		}
	);

	it('names the files where a pattern would take in other data', () => {
		const paths = folder.writeAll({ 'o-1.csv': '', 'o-2.csv': '' });
		folder.write({ 'o-old.csv': '' });
		const hint = applySchemaHint(join(folder.dir, 'o.schema.json'), paths);
		expect(written(hint).$.files[0].$.match).toEqual(['o-1.csv', 'o-2.csv']);
	});

	it('names the files where no pattern fits, and says to move a schema from elsewhere', () => {
		const paths = folder.writeAll({ 'may.csv': '', 'june.csv': '' });
		const hint = applySchemaHint(join(folder.dir, '..', 'o.json'), paths);
		expect(hint).toContain('move it into their folder');
		expect(written(hint)).toEqual({
			$: {
				files: [{ $: { match: ['may.csv', 'june.csv'], schema: 'o.json' } }]
			}
		});
	});

	it('says that files in several folders need one each', () => {
		const paths = folder.writeAll({ 'a/o.csv': '', 'b/o.csv': '' });
		expect(applySchemaHint(join(folder.dir, 'o.json'), paths)).toContain(
			'several folders'
		);
	});
});
