import { describe, expect, it } from 'vitest';
import { holdsCompareRules, rulesFileNames } from './rules-files';

describe('rulesFileNames', () => {
	const folder: Record<string, string> = {
		'a.json': '{}',
		'b.json': '{}',
		'a.aui.json': '{ "id": { "compare": false } }',
		'api-rules.aui.json': '{ "requestId": { "compare": false } }',
		'labels.aui.json': '{ "id": { "label": "ID" } }',
		'aui.json': '{ "id": { "compare": false } }'
	};
	const read = (n: string) => Promise.resolve(folder[n]);

	it('lists the aui files no data file owns that hold compare options', async () => {
		expect(await rulesFileNames(Object.keys(folder), read)).toEqual([
			'api-rules.aui.json'
		]);
	});

	it('tells whether a text sets a compare option, on a field or the whole document', () => {
		expect(holdsCompareRules('{ "$": { "compare": { "trim": true } } }')).toBe(
			true
		);
		expect(holdsCompareRules('{ "id": { "label": "ID" } }')).toBe(false);
		expect(holdsCompareRules('not json')).toBe(false);
	});
});
