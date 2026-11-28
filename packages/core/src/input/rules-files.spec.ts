import { describe, expect, it } from 'vitest';
import {
	holdsCompareRules,
	ruleEdits,
	rulesFileNames,
	withRulesOf
} from './rules-files';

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

describe('withRulesOf', () => {
	it('writes only the compare options, takes out those gone, and leaves the file’s others', () => {
		const current =
			'{ "requestId": { "compare": false }, "status": { "compare": { "trim": true }, "label": "State" } }';
		const options =
			'{ "$": { "view": "pivot", "compare": { "ignoreCase": true } }, "requestId": { "compare": false }, "name": { "label": "Name" } }';
		expect(JSON.parse(withRulesOf(current, options))).toEqual({
			requestId: { compare: false },
			status: { label: 'State' },
			$: { compare: { ignoreCase: true } }
		});
	});

	it('keeps the expected changes too, the comparison’s rules beside them', () => {
		const options =
			'{ "$": { "view": "diff", "expected": { "E17": { "salary": { "from": 3000, "to": 3300 } } } } }';
		expect(JSON.parse(withRulesOf('', options))).toEqual({
			$: { expected: { E17: { salary: { from: 3000, to: 3300 } } } }
		});
	});

	it('keeps notes on the items compared', () => {
		expect(
			JSON.parse(
				withRulesOf('', '{ "$": { "notes": { "E04": "New hire." } } }')
			)
		).toEqual({ $: { notes: { E04: 'New hire.' } } });
	});

	it('starts a new file from nothing', () => {
		expect(
			JSON.parse(withRulesOf('', '{ "a": { "compare": false, "label": "A" } }'))
		).toEqual({ a: { compare: false } });
	});
});

describe('ruleEdits', () => {
	it('keeps the compare and expected edits', () => {
		expect(
			ruleEdits([
				{ pattern: 'a', option: 'compare', value: false },
				{ pattern: '$', option: 'sort', value: { by: 'a', dir: 'asc' } },
				{ pattern: '$', option: 'expected', value: {} }
			])
		).toEqual([
			{ pattern: 'a', option: 'compare', value: false },
			{ pattern: '$', option: 'expected', value: {} }
		]);
	});
});
