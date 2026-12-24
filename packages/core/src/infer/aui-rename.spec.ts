import { describe, expect, it } from 'vitest';
import {
	renameBlockInAui,
	renameSideInAui,
	renameColumnInAui,
	renameFieldInFormula
} from './aui-rename';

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
