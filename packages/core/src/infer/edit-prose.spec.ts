import { describe, expect, it } from 'vitest';
import type { TextEdit } from './edit';
import {
	editFrontMatter,
	editProse,
	frontMatterSource,
	insertProse,
	listItems,
	nameBlock,
	proseSource,
	toggleTask
} from './edit-prose';
import { markdownLayout } from './markdown';

/** Gives the text an edit leaves, or why it was refused. */
const result = (e: TextEdit) => e.text ?? e.refused;

const MD = [
	'---',
	'title: Stock',
	'---',
	'# Stock',
	'',
	'What is **left**.',
	'',
	'| Sku | Price |',
	'| --- | ---: |',
	'| A-1 | 10 |',
	'',
	'- one',
	'- two',
	'',
	'Done.',
	''
].join('\n');

const at = (block: number, part: number, item?: number) => ({
	block,
	part,
	item
});

describe('prose of a markdown file', () => {
	it('gives an element as written, by its block and its place in it', () => {
		expect(proseSource(MD, at(0, 0))).toBe('# Stock');
		expect(proseSource(MD, at(0, 1))).toBe('What is **left**.');
		expect(proseSource(MD, at(2, 0))).toBe('- one\n- two');
		expect(proseSource(MD, at(2, 1))).toBe('Done.');
	});

	it('has no element in a table, nor past the last', () => {
		expect(proseSource(MD, at(1, 0))).toBeUndefined();
		expect(proseSource(MD, at(0, 5))).toBeUndefined();
	});

	it('replaces the element’s characters only, and says what they were', () => {
		const edit = editProse(MD, at(0, 1), 'What is *still* left.');
		expect(result(edit)).toBe(
			MD.replace('What is **left**.', 'What is *still* left.')
		);
		expect(edit.was).toBe('What is **left**.');
		expect(edit.text?.slice(edit.range?.start, edit.range?.end)).toBe(
			'What is *still* left.'
		);
	});

	it('keeps the blank line after it: trailing line breaks typed are dropped', () => {
		expect(result(editProse(MD, at(0, 0), '# Stock today\n\n'))).toBe(
			MD.replace('# Stock\n', '# Stock today\n')
		);
	});

	it('turns one element into another, or into several', () => {
		expect(result(editProse(MD, at(2, 1), '## Done'))).toBe(
			MD.replace('Done.', '## Done')
		);
		expect(result(editProse(MD, at(2, 1), 'Done.\n\nReally.'))).toBe(
			MD.replace('Done.', 'Done.\n\nReally.')
		);
	});

	it('removes an element given nothing', () => {
		expect(result(editProse(MD, at(2, 1), ''))).toBe(MD.replace('Done.', ''));
	});

	it('refuses a fence left open: it would swallow the table and what follows', () => {
		expect(result(editProse(MD, at(0, 1), '```\ncode'))).toBe('broke');
	});

	it('refuses a line that makes the element above it something else', () => {
		const text = 'What is left.\n- one\n\nDone.\n';
		expect(result(editProse(text, at(0, 1), '---'))).toBe('broke');
	});

	it('refuses where the text has no such element', () => {
		expect(result(editProse(MD, at(1, 0), 'x'))).toBe('place');
		expect(result(editProse(MD, at(9, 0), 'x'))).toBe('place');
	});
});

describe('a list’s items', () => {
	const LIST = '- one\n- two\n  - nested\n\n- three\n';

	it('lists each item, a nested list as part of its item, without the blank lines after it', () => {
		expect(listItems(LIST).map((r) => LIST.slice(r.start, r.end))).toEqual([
			'- one',
			'- two\n  - nested',
			'- three'
		]);
		expect(listItems('1. a\n2. b')).toHaveLength(2);
		expect(listItems('Not a list.')).toEqual([]);
	});

	it('gives and changes one item, the others as they were', () => {
		expect(proseSource(MD, at(2, 0, 1))).toBe('- two');
		expect(result(editProse(MD, at(2, 0, 1), '- two, **both**'))).toBe(
			MD.replace('- two', '- two, **both**')
		);
	});

	it('adds an item after it, or removes it', () => {
		expect(result(editProse(MD, at(2, 0, 0), '- one\n- one and a half'))).toBe(
			MD.replace('- one', '- one\n- one and a half')
		);
		expect(result(editProse(MD, at(2, 0, 0), ''))).toBe(
			MD.replace('- one\n', '\n')
		);
	});

	it('refuses an item that stops being one: it would join the item above', () => {
		expect(result(editProse(MD, at(2, 0, 1), 'two'))).toBe('broke');
	});
});

describe('a file with Windows line ends', () => {
	const text =
		'# G\r\n\r\n- [ ] Milk\r\n- [ ] Bread\r\n\r\nSome text,\r\nand more.\r\n';

	it('gives an element with the line breaks a field holds', () => {
		expect(proseSource(text, at(0, 1))).toBe('- [ ] Milk\n- [ ] Bread');
		expect(frontMatterSource('---\r\na: 1\r\nb: 2\r\n---\r\n')).toBe(
			'a: 1\nb: 2'
		);
	});

	it('writes a list, a paragraph and front matter with the line ends they had', () => {
		expect(
			result(editProse(text, at(0, 1), '- [ ] Milk 2\n- [ ] Bread\n- [ ] Ham'))
		).toBe(
			text.replace('Milk', 'Milk 2').replace('Bread', 'Bread\r\n- [ ] Ham')
		);
		expect(result(editProse(text, at(0, 2), 'Some text,\nor less.'))).toBe(
			text.replace('and more', 'or less')
		);
		// An element of one line has none of its own: it takes the file's.
		expect(result(editProse(text, at(0, 0), '# G\n\nNew.'))).toBe(
			text.replace('# G', '# G\r\n\r\nNew.')
		);
		expect(
			result(editFrontMatter('---\r\na: 1\r\n---\r\n', 'a: 1\nb: 2'))
		).toBe('---\r\na: 1\r\nb: 2\r\n---\r\n');
	});

	it('changes nothing for a text left as it was, mixed line ends included', () => {
		const mixed = '- a\r\n- b\n- c\r\n- d\n';
		for (const [md, place] of [
			[text, at(0, 1)],
			[mixed, at(0, 0)]
		] as const)
			expect(result(editProse(md, place, proseSource(md, place)!))).toBe(md);
		expect(result(editProse(mixed, at(0, 0), '- a\n- b\n- C\n- d'))).toBe(
			mixed.replace('c', 'C')
		);
	});

	it('puts a new element down a blank line apart, in the file’s line ends', () => {
		expect(result(insertProse(text, { block: 0, part: 0 }, 'One.\nTwo.'))).toBe(
			text.replace('# G', '# G\r\n\r\nOne.\r\nTwo.')
		);
		expect(result(insertProse(text, { block: 0, part: 2 }, 'End.'))).toBe(
			`${text}\r\nEnd.\r\n`
		);
	});
});

describe('the front matter', () => {
	it('gives its YAML without the lines around it, and changes it there', () => {
		expect(frontMatterSource(MD)).toBe('title: Stock');
		expect(result(editFrontMatter(MD, 'title: Stock\nstatus: done\n'))).toBe(
			MD.replace('title: Stock', 'title: Stock\nstatus: done')
		);
	});

	it('refuses what doesn’t read as YAML: the file would show it as text', () => {
		expect(result(editFrontMatter(MD, 'title: [Stock'))).toBe('broke');
	});

	it('refuses a file with none', () => {
		expect(frontMatterSource('# Stock\n')).toBeUndefined();
		expect(result(editFrontMatter('# Stock\n', 'a: 1'))).toBe('place');
	});

	it('takes TOML where it was TOML', () => {
		const toml = '+++\ntitle = "Stock"\n+++\n# Stock\n';
		expect(frontMatterSource(toml)).toBe('title = "Stock"');
		expect(result(editFrontMatter(toml, 'title = "Count"'))).toBe(
			toml.replace('"Stock"', '"Count"')
		);
		expect(result(editFrontMatter(toml, 'title: Count'))).toBe('broke');
	});
});

describe('a task’s box', () => {
	const TASKS = '- [ ] count A\n- [x] count B\n  - [ ] recount\n';

	it('ticks an open box and clears a done one, nested tasks counted in order', () => {
		expect(result(toggleTask(TASKS, at(0, 0), 0))).toBe(
			TASKS.replace('- [ ] count A', '- [x] count A')
		);
		expect(result(toggleTask(TASKS, at(0, 0), 1))).toBe(
			TASKS.replace('[x] count B', '[ ] count B')
		);
		expect(result(toggleTask(TASKS, at(0, 0), 2))).toBe(
			TASKS.replace('[ ] recount', '[x] recount')
		);
	});

	it('counts the boxes inside one item when given it', () => {
		expect(result(toggleTask(TASKS, at(0, 0, 1), 1))).toBe(
			TASKS.replace('[ ] recount', '[x] recount')
		);
	});

	it('refuses where there is no such box', () => {
		expect(result(toggleTask(TASKS, at(0, 0), 3))).toBe('place');
		expect(result(toggleTask(MD, at(0, 1), 0))).toBe('place');
	});
});

describe('a new element put down', () => {
	it('goes after an element, a blank line apart from what is around it', () => {
		const text = '# Stock\n\nWhat is left.\n\nDone.\n';
		expect(result(insertProse(text, { block: 0, part: 0 }, 'New.'))).toBe(
			'# Stock\n\nNew.\n\nWhat is left.\n\nDone.\n'
		);
		expect(
			result(insertProse(text, { block: 0, part: 2 }, '- [ ] Count\n'))
		).toBe('# Stock\n\nWhat is left.\n\nDone.\n\n- [ ] Count\n');
	});

	it('goes after a table or a block of data, and into an empty file', () => {
		const md = '| a |\n| - |\n| 1 |\n\nAfter.\n';
		const table = markdownLayout(md).blocks.findIndex(
			(b) => b.parts === undefined
		);
		expect(result(insertProse(md, { block: table }, 'Note.'))).toBe(
			'| a |\n| - |\n| 1 |\n\nNote.\n\nAfter.\n'
		);
		expect(result(insertProse('', {}, '# Title'))).toBe('# Title\n');
		expect(result(insertProse('---\nt: 1\n---\n', {}, 'Hi.'))).toBe(
			'---\nt: 1\n---\n\nHi.\n'
		);
	});

	it('writes nothing for blank text, and refuses what would change the rest', () => {
		const text = 'One.\n\nTwo.\n';
		expect(result(insertProse(text, { block: 0, part: 0 }, '  \n'))).toBe(text);
		// A fence left open swallows what follows.
		expect(result(insertProse(text, { block: 0, part: 0 }, '```'))).toBe(
			'broke'
		);
		expect(result(insertProse(text, { block: 5 }, 'x'))).toBe('place');
	});
});

describe('a data block’s name', () => {
	const DATA =
		'# Sales\n\n```csv #sales\nmonth,total\nJan,10\n```\n\n```sql\nSELECT 1\n```\n';
	/** Finds the block that starts with `opening`. */
	const block = (opening: string) =>
		markdownLayout(DATA).blocks.findIndex((b) =>
			DATA.slice(b.range.start).startsWith(opening)
		);

	it('is written over the fence’s name, after its language, or taken off', () => {
		const sales = block('```csv');
		expect(result(nameBlock(DATA, sales, 'by-month'))).toBe(
			DATA.replace('#sales', '#by-month')
		);
		expect(result(nameBlock(DATA, sales, ''))).toBe(
			DATA.replace(' #sales', '')
		);
		const unnamed = DATA.replace(' #sales', '');
		expect(result(nameBlock(unnamed, sales, 'sales'))).toBe(DATA);
		const crlf = (md: string) => md.replaceAll('\n', '\r\n');
		expect(result(nameBlock(crlf(unnamed), sales, 'sales'))).toBe(crlf(DATA));
	});

	it('is refused for a block that isn’t data, or a name a fence can’t give', () => {
		expect(result(nameBlock(DATA, block('```sql'), 'q'))).toBe('place');
		expect(result(nameBlock(DATA, block('```csv'), 'two words'))).toBe('place');
	});
});
