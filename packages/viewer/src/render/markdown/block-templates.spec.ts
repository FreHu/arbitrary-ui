import { describe, expect, it } from 'vitest';
import { blockMarkdown, type BlockKeyword } from './block-templates';

/** Gives the block's markdown with the cursor in it, as `|`, or what it selects, as `«…»`. */
function written(keyword: BlockKeyword, arg?: string) {
	const w = blockMarkdown(keyword, arg, (n) => `Col ${n}`);
	if (!w) return undefined;
	const { text, cursor, selectTo } = w;
	return selectTo === undefined
		? `${text.slice(0, cursor)}|${text.slice(cursor)}`
		: `${text.slice(0, cursor)}«${text.slice(cursor, selectTo)}»${text.slice(selectTo)}`;
}

describe('a table from /table', () => {
	it('names its columns, the cursor in the first row', () => {
		expect(written('table', 'id, name,whatever')).toBe(
			'| id | name | whatever |\n| --- | --- | --- |\n| | |  |  |'
		);
	});

	it('takes a size as columns × rows, or a number of columns, naming them, the first selected to type over', () => {
		expect(written('table', '3x2')).toBe(
			'| «Col 1» | Col 2 | Col 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |'
		);
		expect(written('table', '2 × 1')).toBe(
			'| «Col 1» | Col 2 |\n| --- | --- |\n|  |  |'
		);
		expect(written('table', '4')?.split('\n')).toHaveLength(3);
		expect(written('table')).toBe(written('table', '2x1'));
	});

	it('escapes a | in a name, caps the size, and refuses a column without a name', () => {
		expect(written('table', 'a|b,c')?.split('\n')[0]).toBe('| a\\|b | c |');
		const huge = blockMarkdown('table', '300x900')!.text.split('\n');
		expect(huge).toHaveLength(2 + 50);
		expect(huge[1].match(/---/g)).toHaveLength(20);
		expect(written('table', 'id,,name')).toBeUndefined();
		expect(written('table', '0x3')).toBeUndefined();
	});
});

describe('a file shown in place from /embed', () => {
	it('links the file titled embed, named by its name without its extension', () => {
		expect(written('embed', 'data/timings.csv')).toBe(
			'[timings](data/timings.csv "embed")|'
		);
		expect(written('embed', 'Q1 sales.json')).toBe(
			'[Q1 sales](<Q1 sales.json> "embed")|'
		);
		expect(written('embed')).toBe('[](| "embed")');
	});
});

describe('the other blocks', () => {
	it('give a code block its language, the cursor on its first line', () => {
		expect(written('code', 'sql')).toBe('```sql\n|\n```');
		expect(written('code')).toBe('```\n|\n```');
	});

	it('take what follows as a callout’s or a task’s first line', () => {
		expect(written('warning', 'Zone C is full.')).toBe(
			'> [!WARNING]\n> Zone C is full.|'
		);
		expect(written('note')).toBe('> [!NOTE]\n> |');
		expect(written('task', 'Call the supplier')).toBe(
			'- [ ] Call the supplier|'
		);
	});
});
