import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { markdownHitName, markdownPlaceName } from './markdown-names';

const LOG = `## 10:49:37 · clone test ticket

\`\`\`sql
insert into ticket select 1
\`\`\`

\`\`\`python
print(1)
\`\`\`

| id | note |
|---|---|
| 7 | done |
`;

const segment = (p: string | number) =>
	typeof p === 'number' ? `#${p + 1}` : p;

describe('markdownPlaceName', () => {
	const doc = parseMarkdown(LOG);

	it('names a fenced block by its section and its language, formats in capitals', () => {
		expect(markdownPlaceName(doc, ['blocks', 0, 'text', 1], segment)).toBe(
			'10:49:37 · clone test ticket › SQL'
		);
		expect(markdownPlaceName(doc, ['blocks', 0, 'text', 2], segment)).toBe(
			'10:49:37 · clone test ticket › python'
		);
		expect(markdownPlaceName(doc, ['blocks', 0, 'text', 0], segment)).toBe(
			'10:49:37 · clone test ticket'
		);
	});

	it("names a table's row and field after its section", () => {
		expect(
			markdownPlaceName(doc, ['blocks', 1, 'rows', 0, 'note'], segment)
		).toBe('10:49:37 · clone test ticket › #1 › note');
	});

	it('names a match in a text block by where it lies in the text', () => {
		const text = (doc.blocks[0] as { text: string }).text;
		const at = text.indexOf('print');
		expect(
			markdownHitName(
				doc,
				{
					path: ['blocks', 0, 'text'],
					text,
					ranges: [[at, at + 5]]
				},
				segment
			)
		).toBe('10:49:37 · clone test ticket › python');
	});

	it('leaves data and field names to their paths', () => {
		expect(
			markdownHitName(
				{ a: 1 },
				{
					path: ['a'],
					text: '1',
					ranges: []
				},
				segment
			)
		).toBeUndefined();
		expect(
			markdownPlaceName(
				parseMarkdown('Intro only.\n'),
				['blocks', 0, 'text', 0],
				segment
			)
		).toBeUndefined();
	});
});
