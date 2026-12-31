import { describe, expect, it } from 'vitest';
import { rulesFileNames } from './rules-files';

describe('rulesFileNames', () => {
	const folder: Record<string, string> = {
		'a.json': '{}',
		'b.json': '{}',
		'a.aui.json': '{ "id": { "compare": false } }',
		'api-rules.aui.json': '{ "requestId": { "compare": false } }',
		'labels.aui.json': '{ "id": { "label": "ID" } }',
		'aui.json': '{ "id": { "compare": false } }'
	};
	it('lists the aui files no data file owns that hold options, a mask or a label alone too', async () => {
		const more = {
			...folder,
			'masks.aui.json': '{ "email": { "mask": "redact" } }',
			'empty.aui.json': '{}',
			'broken.aui.json': '{ "id": '
		};
		expect(
			await rulesFileNames(Object.keys(more), (n) =>
				Promise.resolve(more[n as keyof typeof more])
			)
		).toEqual(['api-rules.aui.json', 'labels.aui.json', 'masks.aui.json']);
	});
});
