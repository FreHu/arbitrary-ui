import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applySchemaHint, patternOf } from './apply-schema';
import { TempFolder } from './files-testing';

describe('patternOf', () => {
	it('is what the names share, no number cut in two', () => {
		expect(patternOf(['orders-2026-05.csv', 'orders-2026-06.csv'], [])).toBe(
			'orders-2026-*.csv'
		);
		expect(patternOf(['o-15.json', 'o-25.json'], [])).toBe('o-*.json');
		expect(patternOf(['orders.json', 'orders-2.json'], [])).toBe(
			'orders*.json'
		);
	});

	it('is none where they share too little, or another file would match', () => {
		expect(patternOf(['may.json', 'june.json'], [])).toBeUndefined();
		expect(patternOf(['orders-1.csv', 'orders-2.json'], [])).toBeUndefined();
		expect(
			patternOf(['orders-1.csv', 'orders-2.csv'], ['orders-old.csv'])
		).toBeUndefined();
	});
});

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
