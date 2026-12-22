import { describe, expect, it } from 'vitest';
import type { TextFormat } from './locate';
import { keysAround, rowAround } from './row-around';

const JSON_ORDERS = '{"orders": [{"id": 1, "in": [{"s": "open"}]}, {"id": 2}]}';
const MARKDOWN = `---
status: open
owner: me
---

# Title

Some open
text.

| id | s |
| - | - |
| 1 | open |

\`\`\`json
[{"s": "open"}, {"s": "new"}]
\`\`\`

\`\`\`json
{"a": {"s": "open"}, "b": 1}
\`\`\`
`;

/** Gives the row around the `nth` "open" of a text, as written, and the keys on the way to it. */
function around(text: string, format: TextFormat, nth = 0) {
	let start = -1;
	for (let i = 0; i <= nth; i++) start = text.indexOf('open', start + 1);
	const r = { start, end: start + 4 };
	const row = rowAround(text, r, format);
	return {
		row: text.slice(row.start, row.end),
		keys: keysAround(text, r, format)
	};
}

describe('the row an edit is in', () => {
	it.each<[string, string, TextFormat, number, string, string]>([
		[
			'a line of a CSV',
			'id,s\n1,open\n2,open\n',
			'csv',
			1,
			'2,open',
			'[0,"s"]'
		],
		[
			'the item of the outermost list',
			JSON_ORDERS,
			'json',
			0,
			'{"id": 1, "in": [{"s": "open"}]}',
			'["orders",0,"in",0,"s"]'
		],
		[
			'the field, in no list',
			'{"a": {"s": "open", "n": 1}}',
			'json',
			0,
			'"s": "open"',
			'["a","s"]'
		],
		[
			'the front matter',
			MARKDOWN,
			'markdown',
			0,
			'status: open\nowner: me',
			'["frontMatter","status"]'
		],
		[
			'an element of text',
			MARKDOWN,
			'markdown',
			1,
			'Some open\ntext.',
			'["blocks",0,"text",0]'
		],
		[
			'a table’s row',
			MARKDOWN,
			'markdown',
			2,
			'| 1 | open |',
			'["blocks",0,"rows",0]'
		],
		[
			'an item in a block of data',
			MARKDOWN,
			'markdown',
			3,
			'{"s": "open"}',
			'["blocks",0,"value",0,"s"]'
		],
		[
			'a block of data that is no list',
			MARKDOWN,
			'markdown',
			4,
			'```json\n{"a": {"s": "open"}, "b": 1}\n```',
			'["blocks",0,"value","a","s"]'
		]
	])('is %s', (_, text, format, nth, row, keys) => {
		const found = around(text, format, nth);
		expect(found.row.trim()).toBe(row);
		expect(found.keys).toBe(keys);
	});
});
