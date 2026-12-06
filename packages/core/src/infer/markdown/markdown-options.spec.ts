import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '../markdown';
import { headingAnchor, headingAnchors } from './heading-anchors';
import {
	blockEditPattern,
	nameBlockPattern,
	placeBlockOptions
} from './markdown-options';
import { parseAui } from '../aui';
import { maskValue, REDACTED } from '../values/mask';

const doc = parseMarkdown(
	[
		'# Report',
		'',
		'## Sales by region',
		'',
		'```csv #sales',
		'region,revenue',
		'Nordics,10',
		'```',
		'',
		'More text.',
		'',
		'```json {#orders}',
		'[{ "email": "ann@example.com" }]',
		'```',
		'',
		'## Over time',
		'',
		'| month | units |',
		'| --- | --- |',
		'| Jan | 3 |',
		'',
		'```json',
		'{ "a": 1 }',
		'```',
		''
	].join('\n')
);
const auiOptions = (text: string) => parseAui(text).auiOptions;

describe('markdown block names', () => {
	it('reads a name after the fence’s language, as `#name` or `{#name}`, and the data still reads', () => {
		const data = doc.blocks.filter((b) => b.kind === 'data');
		expect(data.map((b) => b.name)).toEqual(['sales', 'orders', undefined]);
		expect(data[0]).toMatchObject({
			lang: 'csv',
			value: [{ region: 'Nordics', revenue: 10 }]
		});
	});

	it('writes a heading’s anchor as GitHub links to it', () => {
		expect(headingAnchor('Over time')).toBe('over-time');
		expect(headingAnchor('Q&A: what’s new?')).toBe('qa-whats-new');
		expect(headingAnchor('Přehled tržeb')).toBe('přehled-tržeb');
	});

	it('numbers a repeated heading’s anchor as GitHub does, past one another heading took', () => {
		expect(
			headingAnchors(['Install', 'Install', 'Install-1', 'Install', 'Use'])
		).toEqual(['install', 'install-1', 'install-1-1', 'install-2', 'use']);
	});

	it('names the block under a repeated heading by its numbered anchor', () => {
		const twice = parseMarkdown(
			'## Install\n\n| a |\n| - |\n| 1 |\n\n## Install\n\n| b |\n| - |\n| 2 |\n'
		);
		expect(
			Object.keys(
				placeBlockOptions(
					auiOptions(
						JSON.stringify({
							'$.blocks["#install"]': { label: 'x' },
							'$.blocks["#install-1"]': { label: 'y' }
						})
					),
					twice
				)
			)
		).toEqual(['$.blocks[1].rows', '$.blocks[3].rows']);
	});

	it('places options named by a block’s name or its heading', () => {
		const placed = placeBlockOptions(
			auiOptions(
				JSON.stringify({
					'$.blocks.sales': { groupBy: 'region' },
					'$.blocks.orders[].email': { mask: 'redact' },
					'$.blocks["#over-time"].units': { aggregate: 'sum' },
					'$.blocks.missing': { label: 'x' },
					'$.blocks[3].value': { pageSize: 5 }
				})
			),
			doc
		);
		expect(Object.keys(placed).sort()).toEqual(
			[
				'$.blocks[1].value',
				'$.blocks[3].value',
				'$.blocks[3].value[].email',
				'$.blocks[5].rows.units',
				'$.blocks.missing'
			].sort()
		);
		expect(placed['$.blocks[3].value']).toEqual({ pageSize: 5 });
	});

	it('places names under the file’s key when the file sits under one (two files compared)', () => {
		const placed = placeBlockOptions(
			auiOptions(
				JSON.stringify({
					'$.first.blocks.orders[].email': { mask: 'redact' },
					'$["my notes"].blocks.sales': { groupBy: 'region' },
					'$.blocks.sales': { label: 'x' }
				})
			),
			doc,
			['first']
		);
		expect(Object.keys(placed).sort()).toEqual(
			[
				'$.first.blocks[3].value[].email',
				'$["my notes"].blocks.sales',
				'$.blocks.sales'
			].sort()
		);
		expect(
			Object.keys(
				placeBlockOptions(
					auiOptions('{ "$[\\"my notes\\"].blocks.sales": { "label": "x" } }'),
					doc,
					['my notes']
				)
			)
		).toEqual(['$["my notes"].blocks[1].value']);
	});

	it('names a block’s place for saving: by its own name, else by its heading’s anchor', () => {
		expect(nameBlockPattern('$.blocks[1].value', doc)).toBe('$.blocks.sales');
		expect(nameBlockPattern('$.blocks[3].value[].email', doc)).toBe(
			'$.blocks.orders[].email'
		);
		expect(nameBlockPattern('$.blocks[5].rows', doc)).toBe(
			'$.blocks["#over-time"]'
		);
		// The second block under a heading has no name of its own: its place stays.
		expect(nameBlockPattern('$.blocks[7].value', doc)).toBe(
			'$.blocks[7].value'
		);
		expect(nameBlockPattern('$.orders', doc)).toBe('$.orders');
	});

	it('writes an edit under the key the options already use, else under the block’s name', () => {
		const given = auiOptions(
			JSON.stringify({
				'$.blocks.sales': { view: 'code' },
				'$.blocks[5].rows': { view: 'code' }
			})
		);
		expect(blockEditPattern('$.blocks[1].value', given, doc)).toBe(
			'$.blocks.sales'
		);
		expect(blockEditPattern('$.blocks[5].rows', given, doc)).toBe(
			'$.blocks[5].rows'
		);
		expect(blockEditPattern('$.blocks[3].value', given, doc)).toBe(
			'$.blocks.orders'
		);
	});

	it('masks a block named in the options', () => {
		const masked = maskValue(
			doc,
			auiOptions('{"$.blocks.orders[].email": {"mask": "redact"}}')
		) as typeof doc;
		expect(masked.blocks[3]).toMatchObject({ value: [{ email: REDACTED }] });
	});
});
