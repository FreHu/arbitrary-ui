import { describe, expect, it } from 'vitest';
import {
	followRename,
	renameBlockInAui,
	renameSideInAui,
	renameFieldInFormula
} from './aui-rename';
import { columnRenamed } from './column-renamed';
import { resolveOptions, type AuiOptions, type Path } from './aui';
import { EACH, valueAt } from './guards';
import { placedOptions, queried } from './as-shown';
import { parseResponse } from './wire';

/** Renames a column no other table has a name like, in a file whose aui file is its own. */
const renameColumnInAui = (
	text: string,
	table: Path,
	from: string,
	to: string
) =>
	followRename(text, {
		kind: 'column',
		table,
		names: [],
		others: false,
		from,
		to
	}).text;

describe('renameFieldInFormula', () => {
	it('renames the item’s field where the formula reads it, on its own or through row', () => {
		expect(renameFieldInFormula('price * qty', 'price', 'unit')).toBe(
			'unit * qty'
		);
		expect(renameFieldInFormula('round(row.price, 2)', 'price', 'unit')).toBe(
			'round(row.unit, 2)'
		);
		expect(
			renameFieldInFormula('price > 10 ? price : 0', 'price', 'unit')
		).toBe('unit > 10 ? unit : 0');
	});

	it('writes a name with a space in backticks, and reads one written so', () => {
		expect(renameFieldInFormula('price * qty', 'price', 'unit price')).toBe(
			'`unit price` * qty'
		);
		expect(
			renameFieldInFormula('`unit price` * qty', 'unit price', 'unit')
		).toBe('unit * qty');
	});

	it('leaves a list item’s field of the same name, and text that only looks like it', () => {
		expect(
			renameFieldInFormula(
				'sum(lines[price > 5].price) + price',
				'price',
				'unit'
			)
		).toBe('sum(lines[price > 5].price) + unit');
		expect(renameFieldInFormula("note == 'price'", 'price', 'unit')).toBe(
			"note == 'price'"
		);
		expect(renameFieldInFormula('prices + price_eur', 'price', 'unit')).toBe(
			'prices + price_eur'
		);
	});
});

describe('renameColumnInAui', () => {
	const aui = `{
	// how the table opens
	"$": {
		"groupBy": "status",
		"sort": [{ "by": "status" }, { "by": "price", "dir": "desc" }],
		"columns": ["sku", "price", "..."],
		"compute": { "total": "price * qty" },
		"check": { "price": "price >= 0" }
	},
	"price": { "label": "Unit price", "format": "money", "aggregate": "sum" },
	"$[].sku": { "pinned": "start" }
}
`;

	it('renames the column’s key, the table’s options that name it and the formulas that read it', () => {
		expect(renameColumnInAui(aui, [], 'price', 'unit')).toBe(`{
	// how the table opens
	"$": {
		"groupBy": "status",
		"sort": [{ "by": "status" }, { "by": "unit", "dir": "desc" }],
		"columns": ["sku", "unit", "..."],
		"compute": { "total": "unit * qty" },
		"check": { "unit": "unit >= 0" }
	},
	"unit": { "label": "Unit price", "format": "money", "aggregate": "sum" },
	"$[].sku": { "pinned": "start" }
}
`);
	});

	it('renames the column in a link formula of another column', () => {
		expect(
			renameColumnInAui(
				`{ "file": { "link": "'/src/' + file + '#L' + line" } }`,
				[],
				'line',
				'lineNo'
			)
		).toBe(`{ "file": { "link": "'/src/' + file + '#L' + lineNo" } }`);
	});

	it('renames a key that names the column by a path, quoting a name that needs it', () => {
		expect(renameColumnInAui(aui, [], 'sku', 'item no')).toContain(
			'"$[][\\"item no\\"]": { "pinned": "start" }'
		);
		expect(renameColumnInAui(aui, [], 'sku', 'item no')).toContain(
			'"columns": ["item no", "price", "..."]'
		);
		expect(
			renameColumnInAui(
				'{ "$[][\\"item no\\"]": { "hidden": true } }',
				[],
				'item no',
				'sku'
			)
		).toBe('{ "$[].sku": { "hidden": true } }');
	});

	it('renames what a text option of the table names: what it groups by', () => {
		expect(
			renameColumnInAui(
				'{ "$": { "groupBy": "status" } }',
				[],
				'status',
				'state'
			)
		).toBe('{ "$": { "groupBy": "state" } }');
	});

	it('renames each column of a sort list', () => {
		expect(
			renameColumnInAui(
				'{ "$": { "sort": [{ "by": "status" }, { "by": "qty" }, { "by": "status", "dir": "desc" }] } }',
				[],
				'status',
				'state'
			)
		).toBe(
			'{ "$": { "sort": [{ "by": "state" }, { "by": "qty" }, { "by": "state", "dir": "desc" }] } }'
		);
	});

	it('leaves another table’s options, and a key the new name already has', () => {
		const two =
			'{ "$.orders": { "groupBy": "status" }, "$.returns": { "groupBy": "status" } }';
		expect(renameColumnInAui(two, ['orders'], 'status', 'state')).toBe(
			'{ "$.orders": { "groupBy": "state" }, "$.returns": { "groupBy": "status" } }'
		);
		const taken = '{ "price": { "label": "A" }, "unit": { "label": "B" } }';
		expect(renameColumnInAui(taken, [], 'price', 'unit')).toBe(taken);
	});

	it('gives text that isn’t a JSON object back as it was', () => {
		expect(renameColumnInAui('', [], 'a', 'b')).toBe('');
		expect(renameColumnInAui('[1]', [], 'a', 'b')).toBe('[1]');
		expect(renameColumnInAui('{ "a": ', [], 'a', 'b')).toBe('{ "a": ');
	});
});

describe('a column renamed in one of two tables', () => {
	const fence = (name: string, head = 'email,n') =>
		`\`\`\`csv #${name}\n${head}\na@x.com,1\n\`\`\`\n\n`;
	const PIPES = '| email | n |\n| --- | --- |\n| a@x.com | 1 |\n';
	const MASK = { mask: 'redact' };

	/** Renames `email` to `mail` in the table at `table`, and reads what the options are for a column of either. */
	function renamed(
		aui: object,
		text = fence('orders') + fence('people'),
		{ table = ['blocks', 0, 'value'] as Path, name = 'a.md' } = {}
	) {
		const { value } = parseResponse(text, name);
		const r = columnRenamed(value, table, 'email', 'mail');
		const { text: now, kept } = followRename(JSON.stringify(aui), r);
		const options = JSON.parse(now) as AuiOptions;
		const at = (path: Path) =>
			resolveOptions(placedOptions(value, options), path);
		return { now, kept, options, value, r, at };
	}
	const FIRST = ['blocks', 0, 'value'];
	const column = (table: Path, to: string): Path => [...table, EACH, to];

	it.each([
		[
			'a key of its own in each',
			{ '$.blocks.orders[].email': MASK, '$.blocks.people[].email': MASK },
			false
		],
		['one bare key for both', { email: MASK }, true],
		['one path for every block', { '$.blocks[*].value[].email': MASK }, true],
		[
			'a bare key, and one of its own that says something else',
			{ email: MASK, '$.blocks.orders[].email': { label: 'E' } },
			true
		]
	])('keeps the mask of both: %s', (_, aui, kept) => {
		const { at, value, ...did } = renamed(aui);
		const second = [1, 2].find((i) =>
			valueAt(queried(value), ['blocks', i, 'value'])
		)!;
		expect(at(column(FIRST, 'mail'))).toMatchObject(MASK);
		expect(at(column(['blocks', second, 'value'], 'email'))).toMatchObject(
			MASK
		);
		expect(at(column(['blocks', second, 'value'], 'mail'))).toBeUndefined();
		expect(did.kept).toBe(kept);
	});

	it('leaves a mask on the other table alone', () => {
		const aui = { '$.blocks.people[].email': MASK };
		expect(renamed(aui).options).toEqual(aui);
	});

	it('keeps the masks of two markdown tables, which go by the headings above them', () => {
		const text = `# A\n\n${PIPES}\n# B\n\n${PIPES}`;
		const { value } = parseResponse(text, 'a.md');
		const at = [0, 1, 2, 3, 4].filter((i) =>
			valueAt(queried(value), ['blocks', i, 'rows'])
		);
		const [one, two] = at.map((i): Path => ['blocks', i, 'rows']);
		const bare = renamed({ email: MASK }, text, { table: one });
		expect(bare.options).toEqual({
			email: MASK,
			'$.blocks["#a"][].mail': MASK
		});
		const { at: options } = renamed(
			{ '$.blocks["#a"][].email': MASK, '$.blocks["#b"][].email': MASK },
			text,
			{ table: one }
		);
		expect(options(column(one, 'mail'))).toEqual(MASK);
		expect(options(column(two, 'email'))).toEqual(MASK);
	});

	it('renames a bare key no other table uses where it stands, comments and all', () => {
		const { value } = parseResponse(
			fence('orders') + fence('people', 'name,n'),
			'a.md'
		);
		const r = columnRenamed(value, FIRST, 'email', 'mail');
		const aui =
			'{\n\t// Private.\n\t"email": { "mask": "redact" /* all */ }\n}\n';
		expect(followRename(aui, r)).toEqual({
			text: aui.replace('email', 'mail'),
			kept: false
		});
	});

	it('keeps the old key for a table that has the column and no rows yet', () => {
		const text = `${fence('orders')}| email | n |\n| --- | --- |\n`;
		expect(renamed({ email: MASK }, text).kept).toBe(true);
	});

	it('keeps the old key where it can’t tell whether another table has the column', () => {
		const embed = `${fence('orders')}[People](people.csv "embed")\n`;
		expect(renamed({ email: MASK }, embed).options).toEqual({
			email: MASK,
			'$.blocks.orders[].mail': MASK
		});
		const inText = `${fence('orders')}${'```'}json #logs\n[{"body": "{\\"email\\": 1}"}]\n${'```'}\n`;
		expect(renamed({ email: MASK }, inText).kept).toBe(true);
	});

	it('follows in the table’s own options, by its block’s name, and in no other table’s', () => {
		const sort = { sort: [{ by: 'email' }] };
		expect(
			renamed({ '$.blocks.orders': sort, '$.blocks.people': sort }).options
		).toEqual({
			'$.blocks.orders': { sort: [{ by: 'mail' }] },
			'$.blocks.people': sort
		});
		const { options } = renamed({
			'$.blocks[*].value': { ...sort, pageSize: 10 }
		});
		expect(options).toEqual({
			'$.blocks[*].value': { ...sort, pageSize: 10 },
			'$.blocks.orders': { sort: [{ by: 'mail' }] }
		});
	});

	it('follows in the formula of a link in the table, and in no other table’s', () => {
		const link = { link: "'mailto:' + email" };
		const now = { link: "'mailto:' + mail" };
		expect(
			renamed({ '$.blocks.orders[].n': link, '$.blocks.people[].n': link })
				.options
		).toEqual({ '$.blocks.orders[].n': now, '$.blocks.people[].n': link });
		expect(renamed({ n: link }).options).toEqual({
			n: link,
			'$.blocks.orders[].n': now
		});
	});

	it('renames the key of a column called as the field its table is in', () => {
		const text = fence('orders', 'value,n');
		const { value } = parseResponse(text, 'a.md');
		const r = columnRenamed(value, FIRST, 'value', 'worth');
		expect(followRename('{"value":{"mask":"redact"}}', r).text).toBe(
			'{"worth":{"mask":"redact"}}'
		);
	});

	it('makes no further change where it is followed again, and none is lost where it is taken back', () => {
		const { now, value, r } = renamed({ email: { ...MASK, label: 'E' } });
		expect(followRename(now, r)).toEqual({ text: now, kept: false });
		const back = followRename(
			now,
			columnRenamed(value, FIRST, 'mail', 'email')
		);
		const options = JSON.parse(back.text) as AuiOptions;
		expect(options.email).toEqual({ ...MASK, label: 'E' });
		expect(
			resolveOptions(placedOptions(value, options), column(FIRST, 'email'))
		).toEqual(options.email);
	});
});

describe('renameSideInAui', () => {
	it.each([
		['$["Pasted 1"].sub', '$.works.sub'],
		["$['Pasted 1']", '$.works'],
		['$.*.aud', '$.*.aud'],
		['$.a["Pasted 1"]', '$.a["Pasted 1"]'],
		['Pasted 1', 'Pasted 1']
	])('renames a key that starts at the side, and no other: %s', (key, now) => {
		const aui = (k: string) => JSON.stringify({ [k]: { mask: 'redact' } });
		expect(renameSideInAui(aui(key), 'Pasted 1', 'works')).toBe(aui(now));
	});

	it('quotes a name that needs it', () => {
		const aui = (k: string) => JSON.stringify({ [k]: {} });
		expect(renameSideInAui(aui('$.works.sub'), 'works', 'api v2')).toBe(
			aui('$["api v2"].sub')
		);
	});
});

describe('renameBlockInAui', () => {
	it('renames the keys that name the block, however they write it, and nothing else', () => {
		const text = `{
	// Sales by month.
	"$.blocks.sales": { "chart": "bar" },
	"$.blocks.sales.amount": { "format": "money" },
	"$.blocks['sales'][*].city": { "label": "City" },
	"$.blocks.salesmen": { "sort": [{ "by": "name" }] },
	"$.blocks[2].value": {},
	"$.sales": {}
}`;
		expect(renameBlockInAui(text, 'sales', 'orders')).toBe(
			text
				.replace('"$.blocks.sales"', '"$.blocks.orders"')
				.replace('"$.blocks.sales.amount"', '"$.blocks.orders.amount"')
				.replace(`"$.blocks['sales'][*].city"`, '"$.blocks.orders[*].city"')
		);
	});

	it('writes a name a dot can’t take in brackets, and keeps a key the new name already has', () => {
		expect(
			renameBlockInAui('{ "$.blocks.sales.amount": {} }', 'sales', 'by-month')
		).toBe('{ "$.blocks[\\"by-month\\"].amount": {} }');
		const both = '{ "$.blocks.a": { "chart": "bar" }, "$.blocks.b": {} }';
		expect(renameBlockInAui(both, 'a', 'b')).toBe(both);
	});
});
