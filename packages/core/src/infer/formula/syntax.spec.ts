import { describe, expect, it } from 'vitest';
import { colorTokens, fixOf, parseFormula, treeText as show } from './syntax';

const tree = (text: string) => show(parseFormula(text).node);
const problems = (text: string) =>
	parseFormula(text).problems.map(
		(p) => `${p.code}${p.write ? ` ${p.write}` : ''}`
	);

describe('parseFormula', () => {
	it('groups operators by how tightly they bind, the ternary loosest and right to left', () => {
		expect(tree('a + b * c')).toBe('(+ a (* b c))');
		expect(tree('(a + b) * c')).toBe('(* (+ a b) c)');
		expect(tree('a || b && c == d')).toBe('(|| a (&& b (== c d)))');
		expect(tree('-a * !b')).toBe('(* (- a) (! b))');
		expect(tree("a > 1 ? 'x' : b ? 'y' : 'z'")).toBe(
			"(? (> a 1) 'x' (? b 'y' 'z'))"
		);
		expect(tree("'gift' in tags")).toBe("(in 'gift' tags)");
		expect(tree('a - b - c')).toBe('(- (- a b) c)');
	});

	it('reads values: numbers, durations, texts in either quote, lists and the keywords', () => {
		expect(tree('1.5 + 3d - 90s')).toBe('(- (+ 1.5 3d) 90s)');
		expect(tree(`'it\\'s' + "a \\"b\\"" + '\\u00e9'`)).toBe(
			`(+ (+ 'it's' 'a "b"') 'é')`
		);
		expect(tree("['paid', 'refunded']")).toBe("['paid' 'refunded']");
		expect(tree('true && !null')).toBe('(&& true (! null))');
	});

	it('reads paths: fields, positions, every item, a condition, and a value per item', () => {
		expect(tree('customer.name')).toBe('(. customer name)');
		expect(tree('lines[0].sku')).toBe('(. (at lines 0) sku)');
		expect(tree('lines[-1]')).toBe('(at lines -1)');
		expect(tree('lines[].total')).toBe('(. (every lines) total)');
		expect(tree('lines[qty > 5]')).toBe('(where lines (> qty 5))');
		expect(tree('lines[n]')).toBe('(where lines n)');
		expect(tree('lines[1 + 1]')).toBe('(where lines (+ 1 1))');
		expect(tree('lines[].(price * qty)')).toBe(
			'(each (every lines) (* price qty))'
		);
		expect(tree('lines[qty > row.minQty]')).toBe(
			'(where lines (> qty (. row minQty)))'
		);
	});

	it('reads @ as the item a bracket is about, and @ before a name as that field', () => {
		expect(tree("tags[@ == 'gift']")).toBe("(where tags (== @ 'gift'))");
		expect(tree('prices[].(@ * 2)')).toBe('(each (every prices) (* @ 2))');
		expect(tree('lines[@.qty > 5]')).toBe('(where lines (> (. @ qty) 5))');
		expect(tree("@type == 'Person'")).toBe("(== @type 'Person')");
		expect(tree('item.@id')).toBe('(. item @id)');
	});

	it('reads a name in backticks, and any letters as a plain name', () => {
		expect(tree('`Unit price` * množství')).toBe('(* `Unit price` množství)');
		expect(tree('order.`@id`')).toBe('(. order @id)');
	});

	it('reads a function before its first value or after it as the same call', () => {
		expect(tree('lower(name)')).toBe('(lower name)');
		expect(tree('name.lower().trim()')).toBe('(trim. (lower. name))');
		expect(tree('lines[].total.sum().round(2)')).toBe(
			'(round. (sum. (. (every lines) total)) 2)'
		);
		expect(tree('today()')).toBe('(today )');
		expect(tree('x.sum')).toBe('(. x sum)');
	});

	it('keeps each part’s place in the text', () => {
		const { node } = parseFormula('price * `Unit price`');
		expect(
			node.type === 'binary' && [node.right.start, node.right.end]
		).toEqual([8, 20]);
	});

	it('reads what other languages write as what they mean, with a hint', () => {
		expect(tree('a = 1')).toBe('(== a 1)');
		expect(problems('a = 1')).toEqual(['assign ==']);
		expect(problems('a === 1')).toEqual(['strictEquals ==']);
		expect(problems('a !== 1')).toEqual(['strictEquals !=']);
		expect(problems('a <> 1')).toEqual(['notEquals !=']);
		expect(tree("first & ' ' & last")).toBe("(+ (+ first ' ') last)");
		expect(problems("first & ' '")).toEqual(['ampersand +']);
		expect(tree('a and not b or c')).toBe('(|| (&& a (! b)) c)');
		expect(problems('a and not b or c')).toEqual([
			'wordOperator &&',
			'wordOperator !',
			'wordOperator ||'
		]);
		expect(problems('a | b')).toEqual(['singleBar ||']);
	});

	it('knows the fix for an operator another language writes, and only for those', () => {
		const fixed = (text: string) => {
			const { problems } = parseFormula(text);
			const fix = problems.map((p) => fixOf(text, p)).find(Boolean);
			return fix && text.slice(0, fix.start) + fix.insert + text.slice(fix.end);
		};
		expect(fixed('a and b')).toBe('a && b');
		expect(fixed('a = 1')).toBe('a == 1');
		expect(fixed('a <> 1')).toBe('a != 1');
		expect(fixed('not  paid')).toBe('!paid');
		expect(fixed('sum(a')).toBeUndefined();
	});

	it('colors a name before ( as a function, any other as a field, and the keywords as such', () => {
		const text = "lines[].qty.sum() > 3d && `Unit price` in ['a'] || !null #";
		const colored = colorTokens(text).map(
			(t) => `${text.slice(t.start, t.end)}:${t.color}`
		);
		expect(colored).toEqual([
			'lines:field',
			'[:punctuation',
			']:punctuation',
			'.:punctuation',
			'qty:field',
			'.:punctuation',
			'sum:function',
			'(:punctuation',
			'):punctuation',
			'>:operator',
			'3d:number',
			'&&:operator',
			'`Unit price`:field',
			'in:keyword',
			'[:punctuation',
			"'a':text",
			']:punctuation',
			'||:operator',
			'!:operator',
			'null:boolean',
			'#:bad'
		]);
	});

	it('keeps a field named not, and a duration from a word starting with a unit', () => {
		expect(tree('not == 1')).toBe('(== not 1)');
		expect(problems('3days')).toEqual(['unexpected']);
	});

	it('closes what is left open at the end, so a formula being typed has a tree', () => {
		expect(tree('sum(lines[qty > 5')).toBe('(sum (where lines (> qty 5)))');
		expect(problems('sum(lines[qty > 5')).toEqual(['expected ]', 'expected )']);
		expect(tree('price * ')).toBe('(* price _)');
		expect(tree('lines.')).toBe('(. lines ?)');
		expect(tree('name.lower(')).toBe('(lower. name _)');
		expect(tree('a ? b')).toBe('(? a b _)');
		expect(tree('')).toBe('_');
		expect(problems("'open")).toContain('unclosedText');
		expect(problems('`Unit pr')).toEqual(['unclosedName']);
	});

	it('refuses a formula too long, or nested too deep, before its recursion could run out of stack', () => {
		expect(problems(`${'1+'.repeat(2500)}1`)).toEqual(['tooLong']);
		expect(problems(`${'('.repeat(65)}1${')'.repeat(65)}`)).toEqual([
			'tooDeep'
		]);
		expect(problems(`${'('.repeat(60)}1${')'.repeat(60)}`)).toEqual([]);
	});

	it('reports what follows a finished formula, and a character it can’t read', () => {
		expect(problems('a b')).toEqual(['unexpected']);
		expect(problems('a ) + 1')).toEqual(['unexpected']);
		expect(tree('a # b')).toBe('a');
		expect(problems('a # b')).toEqual(['unexpected']);
	});
});
